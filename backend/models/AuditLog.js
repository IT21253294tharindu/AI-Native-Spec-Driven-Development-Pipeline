const mongoose = require('mongoose');

const auditLogSchema = new mongoose.Schema({
  pipelineId: { type: mongoose.Schema.Types.ObjectId, ref: 'Pipeline', default: null },
  eventType: {
    type: String,
    enum: [
      'spec_created',
      'spec_updated',
      'spec_validated',
      'pipeline_started',
      'stage_started',
      'stage_completed',
      'stage_failed',
      'ai_prompt_sent',
      'ai_response_received',
      'approval_requested',
      'approval_decided',
      'quality_gate_result',
      'deployment_started',
      'deployment_completed',
      'pipeline_completed',
      'pipeline_failed'
    ],
    required: true
  },
  stage: { type: String, default: null },
  data: { type: mongoose.Schema.Types.Mixed, default: {} },
  timestamp: { type: Date, default: Date.now }
});

auditLogSchema.index({ pipelineId: 1 });
auditLogSchema.index({ eventType: 1 });
auditLogSchema.index({ timestamp: -1 });

module.exports = mongoose.model('AuditLog', auditLogSchema);
