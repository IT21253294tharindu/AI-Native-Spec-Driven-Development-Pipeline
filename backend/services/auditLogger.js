const AuditLog = require('../models/AuditLog');

//Audit Logger Service
//Captures every event in the pipeline for full traceability.

class AuditLogger {

  //Log an event to the audit trail
  static async log(eventType, data = {}, pipelineId = null, stage = null) {
    try {
      const logEntry = await AuditLog.create({
        pipelineId,
        eventType,
        stage,
        data,
        timestamp: new Date()
      });
      return logEntry;
    } catch (error) {
      console.error('Audit logging failed:', error.message);
    }
  }


  //Log AI interaction (prompt + response)
  static async logAIInteraction(pipelineId, stage, prompt, response, usage) {
    await this.log('ai_prompt_sent', {
      prompt: prompt.substring(0, 5000), // Truncate very long prompts for storage
      fullPromptLength: prompt.length
    }, pipelineId, stage);

    await this.log('ai_response_received', {
      response: typeof response === 'string' ? response.substring(0, 5000) : response,
      usage,
      fullResponseLength: typeof response === 'string' ? response.length : JSON.stringify(response).length
    }, pipelineId, stage);
  }


  //Log a stage transition
  static async logStageStart(pipelineId, stage) {
    return this.log('stage_started', { stage }, pipelineId, stage);
  }

  static async logStageComplete(pipelineId, stage, output = {}) {
    return this.log('stage_completed', { stage, outputSummary: typeof output === 'string' ? output : Object.keys(output) }, pipelineId, stage);
  }

  static async logStageFailed(pipelineId, stage, error) {
    return this.log('stage_failed', { stage, error: error.message || error }, pipelineId, stage);
  }


  //Log approval action
  static async logApproval(pipelineId, checkpoint, decision, reviewer, comments) {
    return this.log('approval_decided', {
      checkpoint,
      decision,
      reviewer,
      comments
    }, pipelineId, checkpoint);
  }


  //Get full audit trail for a pipeline
  static async getByPipeline(pipelineId) {
    return AuditLog.find({ pipelineId }).sort({ timestamp: 1 });
  }


  // Get global audit log with optional filters
  static async getAll(filters = {}, limit = 100, skip = 0) {
    const query = {};
    if (filters.eventType) query.eventType = filters.eventType;
    if (filters.pipelineId) query.pipelineId = filters.pipelineId;
    if (filters.stage) query.stage = filters.stage;
    if (filters.from || filters.to) {
      query.timestamp = {};
      if (filters.from) query.timestamp.$gte = new Date(filters.from);
      if (filters.to) query.timestamp.$lte = new Date(filters.to);
    }

    const [logs, total] = await Promise.all([
      AuditLog.find(query).sort({ timestamp: -1 }).limit(limit).skip(skip),
      AuditLog.countDocuments(query)
    ]);

    return { logs, total, limit, skip };
  }
}

module.exports = AuditLogger;
