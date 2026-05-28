const { getAIClient } = require('./aiClient');
const AuditLogger = require('./auditLogger');
const fs = require('fs').promises;
const path = require('path');

//Code Generator Service
//Generates code from an approved implementation plan using AI.
//All code is sandboxed to the backend/sandbox/ directory.

class CodeGenerator {
  static SANDBOX_DIR = path.join(__dirname, '..', 'sandbox');

  static SYSTEM_PROMPT = `You are an expert Node.js developer. Given an implementation plan and feature specification, generate the actual code files.

Your response MUST be a valid JSON object with this structure:
{
  "files": [
    {
      "path": "relative/path/to/file.js",
      "content": "full file content as a string",
      "description": "What this file does"
    }
  ],
  "changeSummary": "Overall summary of all generated changes",
  "entryPoint": "main file to run, if applicable",
  "dependencies": ["npm-package-names-needed"]
}

Rules:
1. Generate clean, well-commented, production-quality Node.js code
2. Use CommonJS (require/module.exports) syntax
3. All file paths must be relative (no absolute paths)
4. Include proper error handling
5. Follow Node.js best practices
6. Each file should be self-contained with proper imports
7. Generate a package.json if the project needs dependencies`;


  // Generate code files from an approved plan
  static async generateCode(spec, plan, pipelineId) {
    const aiClient = getAIClient();

    const userPrompt = `Generate the implementation code based on this approved plan:

## Feature: ${spec.title}
## Objective: ${spec.objective}

## Implementation Plan:
${JSON.stringify(plan, null, 2)}

## Acceptance Criteria:
${spec.acceptanceCriteria.map((c, i) => `AC-${i + 1}: ${c}`).join('\n')}

Generate all necessary code files. Focus on clean, functional code that satisfies the acceptance criteria.`;

    // Log AI interaction
    await AuditLogger.logAIInteraction(
      pipelineId,
      'code_generation',
      `[SYSTEM]: ${this.SYSTEM_PROMPT}\n\n[USER]: ${userPrompt}`,
      'Awaiting response...',
      {}
    );

    const result = await aiClient.generateJSON(this.SYSTEM_PROMPT, userPrompt);

    // Log response
    await AuditLogger.log('ai_response_received', {
      filesGenerated: result.data.files?.length || 0,
      usage: result.usage,
      model: result.model
    }, pipelineId, 'code_generation');

    // Write generated files to sandbox
    const writtenFiles = [];
    if (result.data.files && Array.isArray(result.data.files)) {
      for (const file of result.data.files) {
        const safePath = this.sanitizePath(file.path);
        if (!safePath) {
          console.warn(`Skipping unsafe path: ${file.path}`);
          continue;
        }

        const fullPath = path.join(this.SANDBOX_DIR, safePath);
        const dir = path.dirname(fullPath);

        await fs.mkdir(dir, { recursive: true });
        await fs.writeFile(fullPath, file.content, 'utf8');

        writtenFiles.push({
          path: safePath,
          fullPath,
          description: file.description,
          content: file.content,
          size: Buffer.byteLength(file.content, 'utf8')
        });
      }
    }

    // Save code generation artifact
    const artifactPath = path.join(__dirname, '..', 'data', 'generated', `codegen_${pipelineId}.json`);
    await fs.writeFile(artifactPath, JSON.stringify({
      files: writtenFiles,
      changeSummary: result.data.changeSummary,
      entryPoint: result.data.entryPoint,
      dependencies: result.data.dependencies
    }, null, 2));

    return {
      files: writtenFiles,
      changeSummary: result.data.changeSummary || 'Code generated successfully',
      entryPoint: result.data.entryPoint,
      dependencies: result.data.dependencies || [],
      usage: result.usage,
      model: result.model,
      artifactPath
    };
  }


  // Sanitize file path to prevent directory traversal
  static sanitizePath(filePath) {

    const normalized = path.normalize(filePath).replace(/^(\.\.[\/\\])+/, ''); // Remove any directory traversal attempts

    // Ensure path doesn't escape sandbox
    const resolved = path.resolve(this.SANDBOX_DIR, normalized);
    if (!resolved.startsWith(path.resolve(this.SANDBOX_DIR))) {
      return null;
    }

    return normalized;
  }


  //Clean the sandbox directory
  static async cleanSandbox() {
    try {
      await fs.rm(this.SANDBOX_DIR, { recursive: true, force: true });
      await fs.mkdir(this.SANDBOX_DIR, { recursive: true });
    } catch (error) {
      console.error('Failed to clean sandbox:', error.message);
    }
  }


  //List all files in the sandbox
  static async listSandboxFiles() {
    const files = [];

    async function walk(dir, baseDir) {
      const entries = await fs.readdir(dir, { withFileTypes: true });
      for (const entry of entries) {
        const fullPath = path.join(dir, entry.name);
        const relativePath = path.relative(baseDir, fullPath);
        if (entry.isDirectory()) {
          await walk(fullPath, baseDir);
        } else {
          const stat = await fs.stat(fullPath);
          files.push({
            path: relativePath.replace(/\\/g, '/'),
            size: stat.size,
            modified: stat.mtime
          });
        }
      }
    }

    try {
      await walk(this.SANDBOX_DIR, this.SANDBOX_DIR);
    } catch { }

    return files;
  }
}

module.exports = CodeGenerator;
