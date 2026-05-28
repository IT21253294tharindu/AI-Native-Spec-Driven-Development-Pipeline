const express = require('express');
const router = express.Router();
const Approval = require('../models/Approval');
const Pipeline = require('../models/Pipeline');
const AuditLogger = require('../services/auditLogger');

/**
 * GET /api/approvals/pending
 * List all pending approvals
 */
router.get('/pending', async (req, res) => {
  try {
    const approvals = await Approval.find({ decision: 'pending' })
      .populate({
        path: 'pipelineId',
        populate: { path: 'specId', select: 'title format' }
      })
      .sort({ createdAt: -1 });

    res.json({ approvals });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * POST /api/approvals/:pipelineId/decide
 * Submit an approval decision
 */
router.post('/:pipelineId/decide', async (req, res) => {
  try {
    const { pipelineId } = req.params;
    const { decision, reviewer, comments, checkpoint } = req.body;

    if (!decision || !['approved', 'rejected'].includes(decision)) {
      return res.status(400).json({ error: 'Decision must be "approved" or "rejected"' });
    }

    const pipeline = await Pipeline.findById(pipelineId);
    if (!pipeline) return res.status(404).json({ error: 'Pipeline not found' });

    // Determine which checkpoint we're deciding on
    const targetCheckpoint = checkpoint || pipeline.currentStage;
    if (!['plan_approval', 'deploy_approval'].includes(targetCheckpoint)) {
      return res.status(400).json({ error: 'Pipeline is not at an approval checkpoint' });
    }

    // Find the pending approval
    const approval = await Approval.findOne({
      pipelineId,
      checkpoint: targetCheckpoint,
      decision: 'pending'
    });

    if (!approval) {
      return res.status(404).json({ error: 'No pending approval found for this checkpoint' });
    }

    // Update the approval
    approval.decision = decision;
    approval.reviewer = reviewer || 'anonymous';
    approval.comments = comments || '';
    approval.decidedAt = new Date();
    await approval.save();

    // Log the approval
    await AuditLogger.logApproval(
      pipelineId, targetCheckpoint, decision, approval.reviewer, approval.comments
    );

    if (decision === 'rejected') {
      // On rejection, update pipeline stage to failed
      const stage = pipeline.stages.find(s => s.stageName === targetCheckpoint);
      if (stage) {
        stage.status = 'failed';
        stage.output = { decision: 'rejected', comments: approval.comments };
        stage.completedAt = new Date();
      }
      pipeline.status = 'failed';
      await pipeline.save();

      await AuditLogger.log('pipeline_failed', {
        reason: `${targetCheckpoint} was rejected`,
        comments: approval.comments
      }, pipelineId, targetCheckpoint);
    }

    // If approved, the frontend should call POST /api/pipeline/:id/resume

    res.json({
      approval,
      message: decision === 'approved'
        ? `${targetCheckpoint} approved. Call POST /api/pipeline/${pipelineId}/resume to continue.`
        : `${targetCheckpoint} rejected. Pipeline has been stopped.`
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * GET /api/approvals/:pipelineId/history
 * Get approval history for a pipeline
 */
router.get('/:pipelineId/history', async (req, res) => {
  try {
    const approvals = await Approval.find({ pipelineId: req.params.pipelineId })
      .sort({ createdAt: 1 });
    res.json({ approvals });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;
