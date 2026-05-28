const { getAIClient } = require('./aiClient');
const AuditLogger = require('./auditLogger');
const fs = require('fs').promises;
const path = require('path');

//Test Generator Service
//Generates unit, integration, and acceptance tests mapped to acceptance criteria from the spec.

class TestGenerator {
  static SANDBOX_DIR = path.join(__dirname, '..', 'sandbox');

  static SYSTEM_PROMPT = `You are an expert test engineer. Given a feature specification, implementation plan, and generated code, produce comprehensive test files.

Your response MUST be a valid JSON object with this structure:
{
  "testFiles": [
    {
      "path": "__tests__/relative/path/test.test.js",
      "content": "full test file content",
      "type": "unit|integration|acceptance",
      "description": "What this test file covers",
      "coversAcceptanceCriteria": ["AC-1", "AC-2"]
    }
  ],
  "coverageMapping": [
    {
      "criteriaId": "AC-1",
      "criteria": "The original acceptance criteria text",
      "testFiles": ["__tests__/path/to/test.js"],
      "testNames": ["should do something"]
    }
  ],
  "testSummary": "Summary of test strategy and coverage"
}

Rules:
1. Use Jest as the test framework
2. Generate descriptive test names using 'describe' and 'it' blocks
3. Every acceptance criteria MUST have at least one corresponding test
4. Include edge cases and error scenarios
5. Use proper assertions (expect, toBe, toEqual, toThrow, etc.)
6. Mock external dependencies when needed
7. All test file paths must start with __tests__/`;

  //Generate tests from spec, plan, and generated code
  static async generateTests(spec, plan, generatedFiles, pipelineId) {
    const aiClient = getAIClient();

    // Read generated code files for context
    let codeContext = '';
    for (const file of generatedFiles.slice(0, 10)) { // Limit to 10 files for context
      try {
        const fullPath = path.join(this.SANDBOX_DIR, file.path);
        const content = await fs.readFile(fullPath, 'utf8');
        codeContext += `\n\n--- File: ${file.path} ---\n${content}`;
      } catch { }
    }

    const userPrompt = `Generate comprehensive tests for this feature:

## Feature: ${spec.title}

## Acceptance Criteria:
${spec.acceptanceCriteria.map((c, i) => `AC-${i + 1}: ${c}`).join('\n')}

## Business Rules:
${spec.businessRules.map((r, i) => `${i + 1}. ${r}`).join('\n')}

## Generated Code:
${codeContext || 'No code context available'}

## Plan Summary:
${plan.summary || JSON.stringify(plan).substring(0, 2000)}

Generate unit tests, integration tests, and acceptance tests. Every acceptance criteria MUST be covered.`;

    // Log AI interaction
    await AuditLogger.logAIInteraction(
      pipelineId,
      'test_generation',
      `[SYSTEM]: ${this.SYSTEM_PROMPT}\n\n[USER]: ${userPrompt}`,
      'Awaiting response...',
      {}
    );

    const result = await aiClient.generateJSON(this.SYSTEM_PROMPT, userPrompt);

    // Log response
    await AuditLogger.log('ai_response_received', {
      testFilesGenerated: result.data.testFiles?.length || 0,
      usage: result.usage,
      model: result.model
    }, pipelineId, 'test_generation');

    // Write test files to sandbox
    const writtenTests = [];
    if (result.data.testFiles && Array.isArray(result.data.testFiles)) {
      for (const testFile of result.data.testFiles) {
        const safePath = testFile.path.replace(/^[\/\\]+/, '');
        const fullPath = path.join(this.SANDBOX_DIR, safePath);
        const dir = path.dirname(fullPath);

        await fs.mkdir(dir, { recursive: true });
        await fs.writeFile(fullPath, testFile.content, 'utf8');

        writtenTests.push({
          path: safePath,
          fullPath,
          type: testFile.type,
          description: testFile.description,
          content: testFile.content,
          coversAcceptanceCriteria: testFile.coversAcceptanceCriteria || []
        });
      }
    }

    // Save test generation artifact
    const artifactPath = path.join(__dirname, '..', 'data', 'tests', `tests_${pipelineId}.json`);
    await fs.writeFile(artifactPath, JSON.stringify({
      testFiles: writtenTests,
      coverageMapping: result.data.coverageMapping || [],
      testSummary: result.data.testSummary
    }, null, 2));

    return {
      testFiles: writtenTests,
      coverageMapping: result.data.coverageMapping || [],
      testSummary: result.data.testSummary || 'Tests generated successfully',
      usage: result.usage,
      model: result.model,
      artifactPath
    };
  }
}

module.exports = TestGenerator;
