const mongoose = require('mongoose');

const approvalSchema = new mongoose.Schema({
  pipelineId: { type: mongoose.Schema.Types.ObjectId, ref: 'Pipeline', required: true },
  checkpoint: {
    type: String,
    enum: ['plan_approval', 'deploy_approval'],
    required: true
  },
  decision: {
    type: String,
    enum: ['approved', 'rejected', 'pending'],
    default: 'pending'
  },
  reviewer: { type: String, default: 'anonymous' },
  comments: { type: String, default: '' },
  reviewData: { type: mongoose.Schema.Types.Mixed, default: null },
  decidedAt: { type: Date, default: null }
}, { timestamps: true });

approvalSchema.index({ pipelineId: 1 });
approvalSchema.index({ decision: 1 });

module.exports = mongoose.model('Approval', approvalSchema);
