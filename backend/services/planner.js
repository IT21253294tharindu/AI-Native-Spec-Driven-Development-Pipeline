const { getAIClient } = require('./aiClient');
const AuditLogger = require('./auditLogger');
const fs = require('fs').promises;
const path = require('path');

//Planning Service
//Converts a validated specification into a structured implementation plan using AI-assisted analysis.

class Planner {
  static SYSTEM_PROMPT = `You are a senior software architect. Given a feature specification, generate a detailed implementation plan in JSON format.

Your response MUST be a valid JSON object with this exact structure:
{
  "summary": "Brief technical design summary (2-3 sentences)",
  "tasks": [
    {
      "id": "TASK-001",
      "title": "Task title",
      "description": "Detailed description of what needs to be done",
      "type": "setup|implementation|testing|configuration",
      "priority": "high|medium|low",
      "dependencies": [],
      "estimatedComplexity": "simple|moderate|complex",
      "files": ["list of files to create or modify"]
    }
  ],
  "technicalDesign": {
    "architecture": "Description of architectural approach",
    "dataModels": "Description of data structures needed",
    "apiEndpoints": "Description of API endpoints if applicable",
    "components": "Description of UI components if applicable"
  },
  "impactedModules": ["list of modules/directories affected"],
  "risks": [
    {
      "description": "Risk description",
      "mitigation": "How to mitigate",
      "severity": "high|medium|low"
    }
  ],
  "testStrategy": {
    "unitTests": "Description of unit test approach",
    "integrationTests": "Description of integration test approach",
    "acceptanceTests": "How acceptance criteria map to tests"
  }
}

Generate realistic, actionable tasks. The code will be generated in a sandbox Node.js project.
Tasks should be ordered by dependency — foundational tasks first.
Be specific about file names and paths relative to the project root.`;


  //Generate an implementation plan from a validated spec
  static async generatePlan(spec, pipelineId) {
    const aiClient = getAIClient();

    const userPrompt = `Generate an implementation plan for the following feature specification:

## Title
${spec.title}

## Objective
${spec.objective}

## User Story
${spec.userStory}

## Business Rules
${spec.businessRules.map((r, i) => `${i + 1}. ${r}`).join('\n')}

## Acceptance Criteria
${spec.acceptanceCriteria.map((c, i) => `AC-${i + 1}: ${c}`).join('\n')}

## Non-Functional Requirements
${spec.nonFunctionalRequirements.length > 0 ? spec.nonFunctionalRequirements.map((r, i) => `${i + 1}. ${r}`).join('\n') : 'None specified'}

## Out of Scope
${spec.outOfScope.length > 0 ? spec.outOfScope.map((r, i) => `${i + 1}. ${r}`).join('\n') : 'None specified'}

Generate a comprehensive implementation plan. The target is a Node.js project in a sandbox directory.`;

    // Log the AI interaction
    await AuditLogger.logAIInteraction(
      pipelineId,
      'planning',
      `[SYSTEM]: ${this.SYSTEM_PROMPT}\n\n[USER]: ${userPrompt}`,
      'Awaiting response...',
      {}
    );

    const result = await aiClient.generateJSON(this.SYSTEM_PROMPT, userPrompt);

    // Log the response
    await AuditLogger.log('ai_response_received', {
      response: result.data,
      usage: result.usage,
      model: result.model
    }, pipelineId, 'planning');

    // Save plan artifact to disk
    const planPath = path.join(__dirname, '..', 'data', 'plans', `plan_${pipelineId}.json`);
    await fs.writeFile(planPath, JSON.stringify(result.data, null, 2));

    return {
      plan: result.data,
      usage: result.usage,
      model: result.model,
      artifactPath: planPath
    };
  }
}

module.exports = Planner;
