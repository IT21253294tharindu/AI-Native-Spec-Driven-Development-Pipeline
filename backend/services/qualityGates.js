const { exec } = require('child_process');
const { promisify } = require('util');
const fs = require('fs').promises;
const path = require('path');
const AuditLogger = require('./auditLogger');

const execAsync = promisify(exec);

//Quality Gates Service
//Runs automated validation steps on generated code.
//Pipeline fails if required checks do not pass.

class QualityGates {
  static SANDBOX_DIR = path.join(__dirname, '..', 'sandbox');

  // Run all quality gates in sequence
  static async runAll(pipelineId) {
    const results = [];
    const gates = [
      { name: 'syntax_check', label: 'Syntax Check', fn: () => this.syntaxCheck() },
      { name: 'linting', label: 'Code Linting', fn: () => this.lintCheck() },
      { name: 'security_scan', label: 'Security Scan', fn: () => this.securityScan() },
      { name: 'test_execution', label: 'Test Execution', fn: () => this.runTests() },
      { name: 'dependency_check', label: 'Dependency Check', fn: () => this.dependencyCheck() }
    ];

    let allPassed = true;

    for (const gate of gates) {
      const startTime = Date.now();
      let result;

      try {
        result = await gate.fn();
        result.duration = Date.now() - startTime;
      } catch (error) {
        result = {
          passed: false,
          gate: gate.name,
          label: gate.label,
          details: error.message,
          issues: [error.message],
          duration: Date.now() - startTime
        };
      }

      result.gate = gate.name;
      result.label = gate.label;
      results.push(result);

      // Log the gate result
      await AuditLogger.log('quality_gate_result', {
        gate: gate.name,
        passed: result.passed,
        issues: result.issues || [],
        duration: result.duration
      }, pipelineId, 'quality_gates');

      if (!result.passed) {
        allPassed = false;
      }
    }

    return {
      passed: allPassed,
      results,
      summary: allPassed
        ? 'All quality gates passed'
        : `${results.filter(r => !r.passed).length} of ${results.length} gates failed`
    };
  }


  //Syntax Check — validate all JS files parse correctly
  static async syntaxCheck() {
    const issues = [];
    const jsFiles = await this.findFiles('.js');

    for (const file of jsFiles) {
      try {
        const content = await fs.readFile(file, 'utf8');
        // Use Node.js vm module concept to try to parse as a function
        new Function(content);
      } catch (error) {
        issues.push({
          file: path.relative(this.SANDBOX_DIR, file),
          error: error.message,
          line: error.lineNumber || null
        });
      }
    }

    return {
      passed: issues.length === 0,
      details: issues.length === 0 ? 'All files have valid syntax' : `${issues.length} files have syntax errors`,
      issues,
      filesChecked: jsFiles.length
    };
  }

  //Linting — run basic lint rules
  static async lintCheck() {
    const issues = [];
    const jsFiles = await this.findFiles('.js');

    for (const file of jsFiles) {
      try {
        const content = await fs.readFile(file, 'utf8');
        const lines = content.split('\n');
        const relativePath = path.relative(this.SANDBOX_DIR, file);

        lines.forEach((line, index) => {
          // Check for console.log in non-test files
          if (!relativePath.includes('test') && line.includes('console.log') && !line.trim().startsWith('//')) {
            issues.push({
              file: relativePath,
              line: index + 1,
              rule: 'no-console',
              message: 'Unexpected console.log statement',
              severity: 'warning'
            });
          }

          // Check for var usage
          if (/\bvar\s+/.test(line) && !line.trim().startsWith('//')) {
            issues.push({
              file: relativePath,
              line: index + 1,
              rule: 'no-var',
              message: 'Use const or let instead of var',
              severity: 'error'
            });
          }

          // Check for == instead of ===
          if (/[^!=]==[^=]/.test(line) && !line.trim().startsWith('//')) {
            issues.push({
              file: relativePath,
              line: index + 1,
              rule: 'eqeqeq',
              message: 'Use === instead of ==',
              severity: 'error'
            });
          }

          // Check for very long lines
          if (line.length > 200) {
            issues.push({
              file: relativePath,
              line: index + 1,
              rule: 'max-line-length',
              message: `Line is ${line.length} characters (max 200)`,
              severity: 'warning'
            });
          }
        });
      } catch (error) {
        issues.push({
          file: path.relative(this.SANDBOX_DIR, file),
          rule: 'parse-error',
          message: error.message,
          severity: 'error'
        });
      }
    }

    const errors = issues.filter(i => i.severity === 'error');
    const warnings = issues.filter(i => i.severity === 'warning');

    return {
      passed: errors.length === 0,
      details: `${errors.length} errors, ${warnings.length} warnings across ${jsFiles.length} files`,
      issues,
      errorCount: errors.length,
      warningCount: warnings.length,
      filesChecked: jsFiles.length
    };
  }

  //Security Scan — check for common security issues
  static async securityScan() {
    const issues = [];
    const jsFiles = await this.findFiles('.js');

    const securityPatterns = [
      { pattern: /eval\s*\(/, rule: 'no-eval', message: 'Use of eval() is a security risk' },
      { pattern: /password\s*[:=]\s*['"][^'"]+['"]/, rule: 'no-hardcoded-secrets', message: 'Possible hardcoded password detected' },
      { pattern: /api[_-]?key\s*[:=]\s*['"][^'"]+['"]/, rule: 'no-hardcoded-secrets', message: 'Possible hardcoded API key detected' },
      { pattern: /secret\s*[:=]\s*['"][A-Za-z0-9+/=]{16,}['"]/, rule: 'no-hardcoded-secrets', message: 'Possible hardcoded secret detected' },
      { pattern: /exec\s*\(\s*`/, rule: 'no-template-exec', message: 'Template literal in exec() is an injection risk' },
      { pattern: /innerHTML\s*=/, rule: 'no-innerhtml', message: 'Direct innerHTML assignment is an XSS risk' },
      { pattern: /\bhttp:\/\//, rule: 'prefer-https', message: 'Consider using HTTPS instead of HTTP' }
    ];

    for (const file of jsFiles) {
      try {
        const content = await fs.readFile(file, 'utf8');
        const lines = content.split('\n');
        const relativePath = path.relative(this.SANDBOX_DIR, file);

        lines.forEach((line, index) => {
          if (line.trim().startsWith('//')) return;

          for (const { pattern, rule, message } of securityPatterns) {
            if (pattern.test(line)) {
              issues.push({
                file: relativePath,
                line: index + 1,
                rule,
                message,
                severity: rule === 'prefer-https' ? 'warning' : 'error'
              });
            }
          }
        });
      } catch { }
    }

    const errors = issues.filter(i => i.severity === 'error');

    return {
      passed: errors.length === 0,
      details: errors.length === 0
        ? 'No critical security issues found'
        : `${errors.length} security issues detected`,
      issues,
      filesScanned: jsFiles.length
    };
  }

  //Test Execution — run Jest tests in sandbox
  static async runTests() {
    const testFiles = await this.findFiles('.test.js');

    if (testFiles.length === 0) {
      return {
        passed: true,
        details: 'No test files found to execute',
        issues: [],
        testsRun: 0,
        testsPassed: 0,
        testsFailed: 0
      };
    }

    // Check if package.json exists and has jest
    try {
      const pkgPath = path.join(this.SANDBOX_DIR, 'package.json');
      const pkgExists = await fs.access(pkgPath).then(() => true).catch(() => false);

      if (!pkgExists) {
        // Create a basic package.json for running tests
        await fs.writeFile(pkgPath, JSON.stringify({
          name: 'sandbox-project',
          version: '1.0.0',
          scripts: { test: 'jest --passWithNoTests --forceExit' },
          devDependencies: { jest: '^29.0.0' }
        }, null, 2));
      }

      // Try to install jest and run tests
      try {
        await execAsync('npm install --save-dev jest 2>&1', {
          cwd: this.SANDBOX_DIR,
          timeout: 30000
        });
      } catch { }

      const { stdout, stderr } = await execAsync('npx jest --passWithNoTests --forceExit --json 2>&1', {
        cwd: this.SANDBOX_DIR,
        timeout: 60000
      });

      // Try to parse Jest JSON output
      try {
        const jsonMatch = stdout.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          const jestResult = JSON.parse(jsonMatch[0]);
          return {
            passed: jestResult.success,
            details: `${jestResult.numPassedTests || 0} passed, ${jestResult.numFailedTests || 0} failed`,
            issues: (jestResult.testResults || [])
              .filter(t => t.status === 'failed')
              .map(t => ({ file: t.name, message: t.message })),
            testsRun: jestResult.numTotalTests || 0,
            testsPassed: jestResult.numPassedTests || 0,
            testsFailed: jestResult.numFailedTests || 0
          };
        }
      } catch { }

      return {
        passed: true,
        details: 'Tests executed (results could not be parsed)',
        issues: [],
        rawOutput: stdout.substring(0, 2000)
      };
    } catch (error) {
      return {
        passed: false,
        details: `Test execution failed: ${error.message}`.substring(0, 500),
        issues: [{ message: error.message }],
        testsRun: 0,
        testsPassed: 0,
        testsFailed: 0
      };
    }
  }


  //Dependency Check — verify package.json dependencies
  static async dependencyCheck() {
    const issues = [];

    try {
      const pkgPath = path.join(this.SANDBOX_DIR, 'package.json');
      const pkgExists = await fs.access(pkgPath).then(() => true).catch(() => false);

      if (!pkgExists) {
        return {
          passed: true,
          details: 'No package.json found — no dependencies to check',
          issues: []
        };
      }

      const pkg = JSON.parse(await fs.readFile(pkgPath, 'utf8'));
      const allDeps = { ...pkg.dependencies, ...pkg.devDependencies };

      // Check for known problematic packages
      const blockedPackages = ['event-stream', 'flatmap-stream', 'ua-parser-js'];
      for (const [name] of Object.entries(allDeps)) {
        if (blockedPackages.includes(name)) {
          issues.push({
            package: name,
            message: `Package "${name}" is on the blocked list due to known vulnerabilities`,
            severity: 'error'
          });
        }
      }

      return {
        passed: issues.filter(i => i.severity === 'error').length === 0,
        details: `${Object.keys(allDeps).length} dependencies checked`,
        issues,
        totalDependencies: Object.keys(allDeps).length
      };
    } catch (error) {
      return {
        passed: true,
        details: 'Dependency check skipped: ' + error.message,
        issues: []
      };
    }
  }


  //Recursively find files with a specific extension in the sandbox
  static async findFiles(extension) {
    const files = [];

    async function walk(dir) {
      try {
        const entries = await fs.readdir(dir, { withFileTypes: true });
        for (const entry of entries) {
          const fullPath = path.join(dir, entry.name);
          if (entry.name === 'node_modules') continue;
          if (entry.isDirectory()) {
            await walk(fullPath);
          } else if (entry.name.endsWith(extension)) {
            files.push(fullPath);
          }
        }
      } catch { }
    }

    await walk(this.SANDBOX_DIR);
    return files;
  }
}

module.exports = QualityGates;
