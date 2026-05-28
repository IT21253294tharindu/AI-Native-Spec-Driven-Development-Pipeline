const mongoose = require('mongoose');

const stageSchema = new mongoose.Schema({
  stageName: {
    type: String,
    enum: [
      'spec_validation',
      'planning',
      'plan_approval',
      'code_generation',
      'test_generation',
      'quality_gates',
      'deploy_approval',
      'deployment'
    ],
    required: true
  },
  status: {
    type: String,
    enum: ['pending', 'running', 'passed', 'failed', 'skipped', 'awaiting_approval'],
    default: 'pending'
  },
  input: { type: mongoose.Schema.Types.Mixed, default: null },
  output: { type: mongoose.Schema.Types.Mixed, default: null },
  error: { type: String, default: null },
  startedAt: { type: Date, default: null },
  completedAt: { type: Date, default: null }
}, { _id: true });

const pipelineSchema = new mongoose.Schema({
  specId: { type: mongoose.Schema.Types.ObjectId, ref: 'Spec', required: true },
  currentStage: {
    type: String,
    enum: [
      'spec_validation',
      'planning',
      'plan_approval',
      'code_generation',
      'test_generation',
      'quality_gates',
      'deploy_approval',
      'deployment',
      'completed',
      'failed'
    ],
    default: 'spec_validation'
  },
  status: {
    type: String,
    enum: ['running', 'paused', 'completed', 'failed'],
    default: 'running'
  },
  stages: [stageSchema],
  metadata: {
    totalTokensUsed: { type: Number, default: 0 },
    totalDuration: { type: Number, default: 0 },
    filesGenerated: [{ type: String }]
  }
}, { timestamps: true });

pipelineSchema.index({ status: 1 });
pipelineSchema.index({ specId: 1 });
pipelineSchema.index({ createdAt: -1 });

module.exports = mongoose.model('Pipeline', pipelineSchema);
