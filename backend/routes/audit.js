const express = require('express');
const router = express.Router();
const AuditLogger = require('../services/auditLogger');

/**
 * GET /api/audit
 * Get global audit log with optional filters
 */
router.get('/', async (req, res) => {
  try {
    const { eventType, pipelineId, stage, from, to, limit = 100, skip = 0 } = req.query;

    const result = await AuditLogger.getAll(
      { eventType, pipelineId, stage, from, to },
      Number(limit),
      Number(skip)
    );

    res.json(result);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * GET /api/audit/:pipelineId
 * Get full audit trail for a specific pipeline
 */
router.get('/:pipelineId', async (req, res) => {
  try {
    const logs = await AuditLogger.getByPipeline(req.params.pipelineId);
    res.json({ logs, total: logs.length });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;
