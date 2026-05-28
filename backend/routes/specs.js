const express = require('express');
const router = express.Router();
const multer = require('multer');
const Spec = require('../models/Spec');
const SpecParser = require('../services/specParser');
const SpecValidator = require('../services/specValidator');
const AuditLogger = require('../services/auditLogger');

// Configure multer for file uploads
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB limit
  fileFilter: (req, file, cb) => {
    const allowed = ['.md', '.markdown', '.yaml', '.yml', '.json'];
    const ext = '.' + file.originalname.split('.').pop().toLowerCase();
    if (allowed.includes(ext)) {
      cb(null, true);
    } else {
      cb(new Error(`Invalid file type. Allowed: ${allowed.join(', ')}`));
    }
  }
});

/**
 * POST /api/specs
 * Create a new spec from file upload or raw content
 */
router.post('/', upload.single('specFile'), async (req, res) => {
  try {
    let content, format, title;

    if (req.file) {
      // File upload
      content = req.file.buffer.toString('utf8');
      format = SpecParser.detectFormat(content, req.file.originalname);
      title = req.body.title || req.file.originalname.replace(/\.[^/.]+$/, '');
    } else if (req.body.content) {
      // Raw content in body
      content = req.body.content;
      format = req.body.format || SpecParser.detectFormat(content);
      title = req.body.title || 'Untitled Spec';
    } else {
      return res.status(400).json({ error: 'No spec content provided. Upload a file or send content in body.' });
    }

    // Parse the spec
    const parsedData = SpecParser.parse(content, format);
    
    // Use the parsed title if it found a real one, otherwise fallback to the user-provided title
    if (parsedData.title && parsedData.title !== 'Untitled Feature') {
      title = parsedData.title;
    } else {
      parsedData.title = title; // Update the parsedData so validation uses the right title
    }

    // Validate
    const validation = SpecValidator.validate(parsedData);

    // Create the spec
    const spec = await Spec.create({
      title,
      format,
      rawContent: content,
      parsedData,
      status: validation.isValid ? 'validated' : 'draft',
      validationErrors: validation.errors
    });

    // Audit log
    await AuditLogger.log('spec_created', {
      specId: spec._id,
      title,
      format,
      validation
    });

    res.status(201).json({
      spec,
      validation
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * GET /api/specs
 * List all specs
 */
router.get('/', async (req, res) => {
  try {
    const { status, page = 1, limit = 20 } = req.query;
    const query = {};
    if (status) query.status = status;

    const specs = await Spec.find(query)
      .sort({ createdAt: -1 })
      .limit(Number(limit))
      .skip((Number(page) - 1) * Number(limit));

    const total = await Spec.countDocuments(query);

    res.json({ specs, total, page: Number(page), limit: Number(limit) });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * GET /api/specs/:id
 * Get a single spec by ID
 */
router.get('/:id', async (req, res) => {
  try {
    const spec = await Spec.findById(req.params.id);
    if (!spec) return res.status(404).json({ error: 'Spec not found' });
    res.json(spec);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * PUT /api/specs/:id
 * Update a spec (creates new version)
 */
router.put('/:id', async (req, res) => {
  try {
    const spec = await Spec.findById(req.params.id);
    if (!spec) return res.status(404).json({ error: 'Spec not found' });

    const { content, format, title } = req.body;

    if (content) {
      const newFormat = format || spec.format;
      const parsedData = SpecParser.parse(content, newFormat);
      
      const newTitle = title || spec.title;
      if (!parsedData.title || parsedData.title === 'Untitled Feature') {
        parsedData.title = newTitle;
      }

      const validation = SpecValidator.validate(parsedData);

      spec.rawContent = content;
      spec.format = newFormat;
      spec.parsedData = parsedData;
      spec.status = validation.isValid ? 'validated' : 'draft';
      spec.validationErrors = validation.errors;
      spec.version += 1;

      if (title) spec.title = title;

      await spec.save();

      await AuditLogger.log('spec_updated', {
        specId: spec._id,
        version: spec.version,
        validation
      });

      res.json({ spec, validation });
    } else {
      if (title) spec.title = title;
      await spec.save();
      res.json({ spec });
    }
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * DELETE /api/specs/:id
 * Delete a spec
 */
router.delete('/:id', async (req, res) => {
  try {
    const spec = await Spec.findByIdAndDelete(req.params.id);
    if (!spec) return res.status(404).json({ error: 'Spec not found' });
    res.json({ message: 'Spec deleted', id: req.params.id });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * POST /api/specs/:id/validate
 * Re-validate a spec
 */
router.post('/:id/validate', async (req, res) => {
  try {
    const spec = await Spec.findById(req.params.id);
    if (!spec) return res.status(404).json({ error: 'Spec not found' });

    const validation = SpecValidator.validate(spec.parsedData);
    spec.status = validation.isValid ? 'validated' : 'draft';
    spec.validationErrors = validation.errors;
    await spec.save();

    await AuditLogger.log('spec_validated', {
      specId: spec._id,
      validation
    });

    res.json({ spec, validation });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;
