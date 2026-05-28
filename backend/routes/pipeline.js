const express = require('express');
const router = express.Router();
const Pipeline = require('../models/Pipeline');
const Spec = require('../models/Spec');
const Approval = require('../models/Approval');
const Planner = require('../services/planner');
const CodeGenerator = require('../services/codeGenerator');
const TestGenerator = require('../services/testGenerator');
const QualityGates = require('../services/qualityGates');
const DeployService = require('../services/deployService');
const AuditLogger = require('../services/auditLogger');

/**
 * POST /api/pipeline/start
 * Start a new pipeline run from a validated spec
 */
router.post('/start', async (req, res) => {
  try {
    const { specId } = req.body;
    if (!specId) return res.status(400).json({ error: 'specId is required' });

    const spec = await Spec.findById(specId);
    if (!spec) return res.status(404).json({ error: 'Spec not found' });
    if (spec.status !== 'validated') {
      return res.status(400).json({ error: 'Spec must be validated before starting a pipeline' });
    }

    // Update spec status
    spec.status = 'in_pipeline';
    await spec.save();

    // Create pipeline with all stages
    const pipeline = await Pipeline.create({
      specId: spec._id,
      currentStage: 'spec_validation',
      status: 'running',
      stages: [
        { stageName: 'spec_validation', status: 'pending' },
        { stageName: 'planning', status: 'pending' },
        { stageName: 'plan_approval', status: 'pending' },
        { stageName: 'code_generation', status: 'pending' },
        { stageName: 'test_generation', status: 'pending' },
        { stageName: 'quality_gates', status: 'pending' },
        { stageName: 'deploy_approval', status: 'pending' },
        { stageName: 'deployment', status: 'pending' }
      ]
    });

    await AuditLogger.log('pipeline_started', {
      pipelineId: pipeline._id,
      specId: spec._id,
      specTitle: spec.title
    }, pipeline._id, 'spec_validation');

    // Run spec validation stage immediately
    await runStage(pipeline, spec, 'spec_validation');

    // Then run planning stage
    await runStage(pipeline, spec, 'planning');

    // Fetch updated pipeline
    const updated = await Pipeline.findById(pipeline._id).populate('specId');
    res.status(201).json(updated);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * GET /api/pipeline
 * List all pipeline runs
 */
router.get('/', async (req, res) => {
  try {
    const { status, page = 1, limit = 20 } = req.query;
    const query = {};
    if (status) query.status = status;

    const pipelines = await Pipeline.find(query)
      .populate('specId', 'title format status')
      .sort({ createdAt: -1 })
      .limit(Number(limit))
      .skip((Number(page) - 1) * Number(limit));

    const total = await Pipeline.countDocuments(query);

    res.json({ pipelines, total, page: Number(page), limit: Number(limit) });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * GET /api/pipeline/:id
 * Get pipeline details
 */
router.get('/:id', async (req, res) => {
  try {
    const pipeline = await Pipeline.findById(req.params.id).populate('specId');
    if (!pipeline) return res.status(404).json({ error: 'Pipeline not found' });

    // Also fetch approvals for this pipeline
    const approvals = await Approval.find({ pipelineId: pipeline._id });

    res.json({ pipeline, approvals });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * POST /api/pipeline/:id/resume
 * Resume pipeline after approval
 */
router.post('/:id/resume', async (req, res) => {
  try {
    const pipeline = await Pipeline.findById(req.params.id);
    if (!pipeline) return res.status(404).json({ error: 'Pipeline not found' });

    if (pipeline.status !== 'paused') {
      return res.status(400).json({ error: 'Pipeline is not paused' });
    }

    const spec = await Spec.findById(pipeline.specId);

    if (pipeline.currentStage === 'plan_approval') {
      // Check if plan was approved
      const approval = await Approval.findOne({
        pipelineId: pipeline._id,
        checkpoint: 'plan_approval',
        decision: 'approved'
      });
      if (!approval) {
        return res.status(400).json({ error: 'Plan must be approved before resuming' });
      }

      pipeline.status = 'running';
      await pipeline.save();

      // Continue with code generation, test generation, and quality gates
      await runStage(pipeline, spec, 'code_generation');
      await runStage(pipeline, spec, 'test_generation');
      await runStage(pipeline, spec, 'quality_gates');

    } else if (pipeline.currentStage === 'deploy_approval') {
      const approval = await Approval.findOne({
        pipelineId: pipeline._id,
        checkpoint: 'deploy_approval',
        decision: 'approved'
      });
      if (!approval) {
        return res.status(400).json({ error: 'Deployment must be approved before resuming' });
      }

      pipeline.status = 'running';
      await pipeline.save();

      // Run deployment
      await runStage(pipeline, spec, 'deployment');
    }

    const updated = await Pipeline.findById(pipeline._id).populate('specId');
    res.json(updated);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * POST /api/pipeline/:id/retry
 * Retry a failed stage
 */
router.post('/:id/retry', async (req, res) => {
  try {
    const pipeline = await Pipeline.findById(req.params.id);
    if (!pipeline) return res.status(404).json({ error: 'Pipeline not found' });

    if (pipeline.status !== 'failed') {
      return res.status(400).json({ error: 'Only failed pipelines can be retried' });
    }

    const spec = await Spec.findById(pipeline.specId);
    const failedStage = pipeline.currentStage;

    pipeline.status = 'running';
    await pipeline.save();

    await runStage(pipeline, spec, failedStage);

    const updated = await Pipeline.findById(pipeline._id).populate('specId');
    res.json(updated);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * GET /api/pipeline/:id/files
 * Get generated files for a pipeline
 */
router.get('/:id/files', async (req, res) => {
  try {
    const files = await CodeGenerator.listSandboxFiles();
    res.json({ files });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * GET /api/pipeline/:id/file-content
 * Get content of a specific generated file
 */
router.get('/:id/file-content', async (req, res) => {
  try {
    const { filePath } = req.query;
    if (!filePath) return res.status(400).json({ error: 'filePath query param required' });

    const fs = require('fs').promises;
    const path = require('path');
    const safePath = path.join(CodeGenerator.SANDBOX_DIR, filePath);

    // Prevent directory traversal
    if (!safePath.startsWith(path.resolve(CodeGenerator.SANDBOX_DIR))) {
      return res.status(403).json({ error: 'Access denied' });
    }

    const content = await fs.readFile(safePath, 'utf8');
    res.json({ filePath, content });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// ---- Internal Stage Runner ----

async function runStage(pipeline, spec, stageName) {
  const stage = pipeline.stages.find(s => s.stageName === stageName);
  if (!stage) return;

  stage.status = 'running';
  stage.startedAt = new Date();
  pipeline.currentStage = stageName;
  await pipeline.save();

  await AuditLogger.logStageStart(pipeline._id, stageName);

  try {
    let output;

    switch (stageName) {
      case 'spec_validation':
        output = { message: 'Spec already validated', parsedData: spec.parsedData };
        break;

      case 'planning':
        const planResult = await Planner.generatePlan(spec.parsedData, pipeline._id);
        output = planResult;

        // Create approval request for plan
        await Approval.create({
          pipelineId: pipeline._id,
          checkpoint: 'plan_approval',
          decision: 'pending'
        });

        await AuditLogger.log('approval_requested', {
          checkpoint: 'plan_approval',
          message: 'Plan generated — awaiting human approval'
        }, pipeline._id, 'plan_approval');

        // Pause pipeline for approval
        stage.status = 'passed';
        stage.output = output;
        stage.completedAt = new Date();

        const planApprovalStage = pipeline.stages.find(s => s.stageName === 'plan_approval');
        planApprovalStage.status = 'awaiting_approval';
        planApprovalStage.startedAt = new Date();

        pipeline.currentStage = 'plan_approval';
        pipeline.status = 'paused';
        pipeline.metadata.totalTokensUsed += (output.usage?.totalTokens || 0);
        await pipeline.save();

        await AuditLogger.logStageComplete(pipeline._id, 'planning', output);
        return; // Stop here — wait for approval

      case 'code_generation':
        // Clean sandbox first
        await CodeGenerator.cleanSandbox();

        // Get plan from planning stage output
        const planStage = pipeline.stages.find(s => s.stageName === 'planning');
        const plan = planStage?.output?.plan || {};

        const codeResult = await CodeGenerator.generateCode(spec.parsedData, plan, pipeline._id);
        output = codeResult;
        pipeline.metadata.filesGenerated = codeResult.files.map(f => f.path);
        pipeline.metadata.totalTokensUsed += (codeResult.usage?.totalTokens || 0);
        break;

      case 'test_generation':
        const codeStage = pipeline.stages.find(s => s.stageName === 'code_generation');
        const generatedFiles = codeStage?.output?.files || [];
        const planData = pipeline.stages.find(s => s.stageName === 'planning')?.output?.plan || {};

        const testResult = await TestGenerator.generateTests(
          spec.parsedData, planData, generatedFiles, pipeline._id
        );
        output = testResult;
        pipeline.metadata.totalTokensUsed += (testResult.usage?.totalTokens || 0);
        break;

      case 'quality_gates':
        const gateResults = await QualityGates.runAll(pipeline._id);
        output = gateResults;

        if (gateResults.passed) {
          // Create deployment approval request
          await Approval.create({
            pipelineId: pipeline._id,
            checkpoint: 'deploy_approval',
            decision: 'pending'
          });

          await AuditLogger.log('approval_requested', {
            checkpoint: 'deploy_approval',
            message: 'Quality gates passed — awaiting deployment approval'
          }, pipeline._id, 'deploy_approval');

          stage.status = 'passed';
          stage.output = output;
          stage.completedAt = new Date();

          const deployApprovalStage = pipeline.stages.find(s => s.stageName === 'deploy_approval');
          deployApprovalStage.status = 'awaiting_approval';
          deployApprovalStage.startedAt = new Date();

          pipeline.currentStage = 'deploy_approval';
          pipeline.status = 'paused';
          await pipeline.save();

          await AuditLogger.logStageComplete(pipeline._id, 'quality_gates', output);
          return; // Stop for approval
        } else {
          // Quality gates failed
          throw new Error(gateResults.summary);
        }

      case 'deployment':
        const deployResult = await DeployService.deploy(pipeline._id, spec.parsedData);
        output = deployResult;

        // Mark deploy approval stage as passed
        const depApprovalStage = pipeline.stages.find(s => s.stageName === 'deploy_approval');
        if (depApprovalStage && depApprovalStage.status === 'awaiting_approval') {
          depApprovalStage.status = 'passed';
          depApprovalStage.completedAt = new Date();
        }

        // Mark pipeline as completed
        stage.status = 'passed';
        stage.output = output;
        stage.completedAt = new Date();
        pipeline.currentStage = 'completed';
        pipeline.status = 'completed';
        await pipeline.save();

        await AuditLogger.logStageComplete(pipeline._id, 'deployment', output);
        await AuditLogger.log('pipeline_completed', {
          pipelineId: pipeline._id,
          totalTokensUsed: pipeline.metadata.totalTokensUsed
        }, pipeline._id, 'deployment');
        return;

      default:
        output = { message: `Unknown stage: ${stageName}` };
    }

    // Mark stage as passed
    stage.status = 'passed';
    stage.output = output;
    stage.completedAt = new Date();
    await pipeline.save();

    await AuditLogger.logStageComplete(pipeline._id, stageName, output);

  } catch (error) {
    stage.status = 'failed';
    stage.error = error.message;
    stage.completedAt = new Date();
    pipeline.status = 'failed';
    await pipeline.save();

    await AuditLogger.logStageFailed(pipeline._id, stageName, error);
  }
}

module.exports = router;
