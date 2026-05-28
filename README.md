# AI-Native Spec-Driven Development Pipeline

A lightweight prototype of an AI-powered development pipeline that transforms feature specifications into running code.

## Features
1. **Spec Intake**: Automatically parses Markdown, YAML, or JSON specifications.
2. **AI Planning**: Breaks the spec down into actionable implementation tasks.
3. **Approval Checkpoints**: Safely pauses the workflow to require manual "Admin Review" before generating code or deploying.
4. **Code & Test Generation**: AI generates functional Node.js application files and Jest test scripts into an isolated sandbox folder.
5. **Quality Gates**: Automatically runs syntax validation and dependency checks. 
6. **Immutable Audit Trail**: Saves all events, decisions, and generated file artifacts to guarantee full traceability.

## Technology Stack
* **Backend**: Node.js, Express, MongoDB (Mongoose)
* **Frontend**: React (Vite)
* **AI Provider**: OpenAI (`gpt-4o-mini`)

## Setup Instructions

### 1. Backend Setup
```bash
cd backend
npm install
```
Configure your `.env` file with your credentials:
**IMPORTANT:** Edit `backend/.env` and insert your actual `OPENAI_API_KEY` and `MONGODB_URI`.
```bash
npm run dev
# Running on http://localhost:5000
```

### 2. Frontend Setup
```bash
cd frontend
npm install
npm run dev
# Running on http://localhost:5173
```

## How to use the App
1. Open [http://localhost:5173](http://localhost:5173) in your browser.
2. Go to **New Pipeline**.
3. Paste an example specification (three templates are provided in the `examples/` directory).
4. Click **Parse & Validate**, then **Start Pipeline**.
5. Watch the pipeline move continuously through all stages, stopping for your approvals and ending by exporting deployment artifacts.

## High-Level Architecture
* **State Management (MongoDB)**: Used to effortlessly track pipeline status and maintain the audit log system.
* **Separation of Concerns**: The AI processing logic, code generation, and validation pipelines are completely separated into standalone modular services.
* **Future Improvements**: If the AI produces code that fails a quality gate, the pipeline will currently halt. A planned future enhancement is an automated self-healing loop that re-prompts the AI with the error message until the tests pass.
