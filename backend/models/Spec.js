const mongoose = require('mongoose');

const parsedDataSchema = new mongoose.Schema({
  title: { type: String, default: '' },
  objective: { type: String, default: '' },
  userStory: { type: String, default: '' },
  businessRules: [{ type: String }],
  acceptanceCriteria: [{ type: String }],
  nonFunctionalRequirements: [{ type: String }],
  outOfScope: [{ type: String }]
}, { _id: false });

const specSchema = new mongoose.Schema({
  title: { type: String, required: true },
  format: { type: String, enum: ['markdown', 'yaml', 'json'], required: true },
  rawContent: { type: String, required: true },
  parsedData: { type: parsedDataSchema, required: true },
  status: {
    type: String,
    enum: ['draft', 'validated', 'in_pipeline', 'completed'],
    default: 'draft'
  },
  version: { type: Number, default: 1 },
  validationErrors: [{ type: String }]
}, { timestamps: true });

specSchema.index({ status: 1 });
specSchema.index({ createdAt: -1 });

module.exports = mongoose.model('Spec', specSchema);
