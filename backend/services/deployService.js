const fs = require('fs').promises;
const path = require('path');
const AuditLogger = require('./auditLogger');

//Deploy Service
//Captures deployment evidence and produces deployment artifacts.

class DeployService {
  static SANDBOX_DIR = path.join(__dirname, '..', 'sandbox');
  static DATA_DIR = path.join(__dirname, '..', 'data');


  static async deploy(pipelineId, spec) {
    await AuditLogger.log('deployment_started', {
      pipelineId,
      specTitle: spec.title
    }, pipelineId, 'deployment');

    //Collect all sandbox files
    const files = await this.collectFiles();

    //Create deployment manifest
    const manifest = {
      pipelineId,
      feature: spec.title,
      deployedAt: new Date().toISOString(),
      environment: 'sandbox',
      files: files.map(f => ({
        path: f.path,
        size: f.size,
        checksum: this.simpleHash(f.content)
      })),
      totalFiles: files.length,
      totalSize: files.reduce((sum, f) => sum + f.size, 0)
    };

    //Save deployment manifest
    const manifestPath = path.join(this.DATA_DIR, 'audit', `deploy_${pipelineId}.json`);
    await fs.writeFile(manifestPath, JSON.stringify(manifest, null, 2));

    //Log deployment completion
    await AuditLogger.log('deployment_completed', {
      manifest: {
        ...manifest,
        files: manifest.files // Include file list in audit
      }
    }, pipelineId, 'deployment');

    return {
      success: true,
      manifest,
      artifactPath: manifestPath,
      message: `Deployed ${files.length} files to sandbox environment`
    };
  }


  //Collect all files from the sandbox
  static async collectFiles() {
    const files = [];

    async function walk(dir, baseDir) {
      try {
        const entries = await fs.readdir(dir, { withFileTypes: true });
        for (const entry of entries) {
          const fullPath = path.join(dir, entry.name);
          if (entry.name === 'node_modules') continue;
          if (entry.isDirectory()) {
            await walk(fullPath, baseDir);
          } else {
            const content = await fs.readFile(fullPath, 'utf8').catch(() => '');
            const stat = await fs.stat(fullPath);
            files.push({
              path: path.relative(baseDir, fullPath).replace(/\\/g, '/'),
              content,
              size: stat.size
            });
          }
        }
      } catch { }
    }

    await walk(this.SANDBOX_DIR, this.SANDBOX_DIR);
    return files;
  }

  // Simple hash for file integrity checking
  static simpleHash(content) {
    let hash = 0;
    for (let i = 0; i < content.length; i++) {
      const char = content.charCodeAt(i);
      hash = ((hash << 5) - hash) + char;
      hash = hash & hash;
    }
    return Math.abs(hash).toString(16).padStart(8, '0');
  }
}

module.exports = DeployService;
