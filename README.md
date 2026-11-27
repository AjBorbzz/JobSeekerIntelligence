# Job Intelligence

Local AI-powered job analysis, relevance scoring, and interview proof-of-concept (POC) generation with a Next.js workspace and a FastAPI backend.

The project is designed to take a job advertisement, interpret what the employer is actually asking for, measure how relevant the job is to a user's search criteria, and generate a small proof-of-concept project that demonstrates the most important skills and business needs described in the job.

> Development status: **Local UI, SQLite persistence, and the job-to-report workflow are available.**
> The project is currently a local proof of concept and is not production-ready.

[Run the app](#run-the-app-locally) · [Use the workspace](#use-the-workspace) · [API reference](#api-reference) · [Evaluation tools](#run-the-evaluation-tools) · [Troubleshooting](#troubleshooting)

## Run the app locally

Use Python 3.11, Node.js 20.9 or later with npm, and Ollama. Set up the checkout, dependencies, and models once. For later sessions, start Ollama, FastAPI, and Next.js in that order.

### 1. Open the project directory

If you already have the project, open a terminal in its root directory. To start with a fresh checkout, run the following commands.

```bash
git clone https://github.com/AjBorbzz/JobSeekerIntelligence.git job-intelligence
cd job-intelligence
```

### 2. Install the dependencies

Create and activate the Python environment. On macOS or Linux, run the following commands.

```bash
python3 -m venv .venv
source .venv/bin/activate
```

On Windows PowerShell, use these commands instead.

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
```

With the environment active, install the backend and frontend dependencies from the repository root.

```bash
python -m pip install -r requirements.txt
npm --prefix frontend ci
```

### 3. Start Ollama and install the models

Open the Ollama desktop app or run `ollama serve` in a separate terminal and leave it running. Use `ollama list` to see which models are installed. Pull any missing models from another terminal.

```bash
ollama pull gemma4:12b
ollama pull nomic-embed-text
ollama pull qwen3:8b
```

| Model | Used for |
|---|---|
| `gemma4:12b` | Normalizing pasted job text, analyzing jobs, matching résumés, and generating proposals |
| `nomic-embed-text:latest` | Semantic and hybrid relevance scores, including the job relevance score calculated when generating a proposal |
| `qwen3:8b` | Evaluating how well a proposal covers the job requirements |

### 4. Start FastAPI

From the repository root with `.venv` active, run the following command and leave the terminal open.

```bash
python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

FastAPI opens or initializes `data/job_intelligence.db` at startup. Open the health endpoint to confirm that it returns `"status": "ok"`. [FastAPI health](http://127.0.0.1:8000/health)

### 5. Start Next.js and open the workspace

In a new terminal, open the repository root and start the frontend.

```bash
npm --prefix frontend run dev
```

Open the workspace and look for **API connected** in the top bar. Click the status button to check the connection again. Select **Overview** in the sidebar to explore the app’s capabilities and an example workflow. [Job Intelligence workspace](http://127.0.0.1:3000) · [Feature overview](http://127.0.0.1:3000/overview)

If FastAPI uses a different address, copy `frontend/.env.example` to `frontend/.env.local`, set `FASTAPI_URL` to the backend address, and restart Next.js. [Frontend setup and production build](frontend/README.md)

### 6. Stop or restart the app

Press `Ctrl+C` in the Next.js and FastAPI terminals. If you started Ollama with `ollama serve`, press `Ctrl+C` in that terminal when you are done with Ollama. Saved records persist in SQLite. Start the services again and use **Saved jobs** to reopen a record.

## Use the workspace

For a first run, choose **Use an example** under **Analyze job**, analyze it, calculate a relevance score, then generate and evaluate a proposal. The sidebar lets you switch features while working with the active job.

### Analyze a job

1. Select **Analyze job** in the sidebar.
2. Paste a role title or full job posting into **Role title or description**, or select **Use an example**. The field accepts 2–20,000 characters after trimming. A full posting gives the model more evidence than a title alone.
3. Click **Analyze job**. The app saves the normalized job details first, then uses Ollama to analyze the posting. Wait for **Analysis results** to show the role summary.
4. Review the required and preferred skills, responsibilities, and other details found in the posting. Expand **Source text** and **Supporting excerpts** when available to check the analysis against the original wording.
5. Click **Check relevance** to score the job, or choose **Proof of concept** to start a proposal.

If the job was saved and analysis failed, click **Analyze saved job** to retry on the same record. If the save could not be confirmed, click **Check saved jobs** and look for the posting before submitting the draft again.

### Reopen a saved job

1. Select **Saved jobs**. Use **Filter by title or company** to find the posting. Click **Refresh** to reload the library.
2. Click the job row. The workspace opens **Analyze job**, selects that record as the active job, and loads its saved analysis.
3. If the job has no analysis yet, click **Analyze saved job**. Use **Relevance** or **Proof of concept** to view saved results for the active job.

You can also open a job directly from **Recent jobs** on the analysis page.

### Score job relevance

1. Open a saved job with an analysis and select **Relevance**.
2. Choose **Hybrid** to combine semantic similarity with role, skill, and work-constraint checks. Choose **Semantic** to compare the search query with the analyzed job using embeddings.
3. Enter a **Search query**, such as `Python backend developer`. For **Hybrid**, optionally add comma-separated **Required skills** and **Preferred skills**, select **Work types**, and enter **Maximum weekly hours**. Leave criteria you do not need blank.
4. Click **Calculate score**. Review the score out of 100 and the displayed similarity or component scores. Use the same search criteria when comparing several jobs.
5. Open entries in **Score history** to review past runs. Use the refresh icon to reload the history and **Load older scores** when shown.

### Match a résumé or CV to a job

1. Paste and analyze a job under **Analyze job**, or open an analyzed record from **Saved jobs**.
2. Select **Match résumé** in the analysis results or open **Résumés** in the sidebar.
3. Pick a file under **Résumé or CV file** and click **Import résumé**. The app accepts text-based PDF, DOCX, and UTF-8 TXT files up to 5 MB. Convert scanned pages to selectable text before importing them.
4. Select the **Saved résumé** and **Saved job** to compare. Click **Compare résumé** and wait for Ollama to assess the evidence. Use **Open job analysis** if the job still needs analysis.
5. Review **Overall match**, **Skills**, and **Experience**. Expand **Résumé evidence** to check what supported a rating, and use **Recommended improvements** to decide what to clarify or add from your real experience. A full posting provides more criteria than a title alone.
6. Import a revised file and compare it with the same job to review the changes. Saved comparisons load automatically for the selected résumé and job. Use **Compare again** to refresh the assessment, **Download original** to retrieve the file, or **Remove** to delete the stored résumé and its comparisons.

The app stores the original files, extracted text, and comparisons in its local SQLite database. Matching runs through local Ollama with `gemma4:12b`. Scores describe the evidence in the résumé for the selected job. Review the excerpts and use changes you can substantiate.

### Generate and evaluate a proof of concept

1. Open an analyzed job and select **Proof of concept**.
2. Enter a **Search focus** and choose **Mini**, **Small**, or **Medium** under **Maximum complexity**. Click **Generate proposal**. If a saved proposal already appears, start with the next step.
3. Review the proposal’s objective, features, architecture, implementation steps, demo scenario, and acceptance criteria. Use the proposal as a plan for a project you can build and demonstrate.
4. Click **Evaluate proposal**. Review **Coverage evaluation** for strengths, gaps, and unnecessary complexity. Expand **Requirement evidence** to see the explanation and supporting proposal excerpts for each requirement.
5. Use **Refresh results** to reload the saved proposal and evaluation, especially after an interrupted request.

### Download a PDF report

1. Open a saved job and select **Proof of concept**.
2. Click **Download PDF** and open the downloaded file. You can export at any stage. The report uses saved job facts and adds the analysis, most recent proposal, and its linked evaluation when available.
3. To include a proposal and evaluation, save both first and download the report again. With a proposal, the report shows the job relevance score recorded when that proposal was generated. Use **Score history** in the workspace for separately calculated scores.

### Import a job from HTML

1. Select **Import jobs** and choose **Pasted HTML**.
2. Copy the posting’s HTML source into **Job posting HTML**. Select **JSON-LD JobPosting** for HTML containing `JobPosting` structured data or **Example HTML format** for markup using the repository’s `data-job-*` attributes. [JSON-LD example](tests/fixtures/jsonld_job.html) · [Example HTML format](tests/fixtures/example_job.html)
3. For HTML with multiple `JobPosting` entries, enter the **Job index**, starting at `0`. If there is a single entry, leave the index blank. Add the original **Source URL** if you have it.
4. Click **Import posting**, review any import warnings, and click **Open saved job**. Click **Analyze saved job** to run the analysis when you are ready.

### Search and import from Greenhouse

1. Open a public Greenhouse board you want to search and find the company slug in its URL. For example, enter `company-name` as the **Board token** for `https://job-boards.greenhouse.io/company-name`.
2. In **Import jobs**, choose **Greenhouse**. Enter the board token and a **Search query**, then click **Search board**. The backend searches the specified board for the query terms in job titles and descriptions.
3. Choose a result and click **Import**. If that posting is already in your library, the app returns its existing record. If the app reports a collection cooldown, wait before retrying.
4. Click **Open saved job**, review the imported details and any warnings, and click **Analyze saved job** to continue.

### Use the API

1. Open **API documentation** in the workspace sidebar or go directly to FastAPI’s Swagger UI. The original FastAPI workspace is also available at `/ui`. [Swagger UI](http://127.0.0.1:8000/docs) · [Original workspace](http://127.0.0.1:8000/ui)
2. Expand the endpoint you want, click **Try it out**, fill in the required fields, and click **Execute**.
3. For a full workflow, start with `POST /jobs/manual`. Copy the returned `id` into the `job_id` field of later requests for analysis, scoring, proposals, evaluation, and PDF export. [API reference](#api-reference) · [Example requests](#example-workflow)

---

## Project Goals

The complete application is intended to:

1. Accept or collect job listings from an authorized source.
2. Preserve factual job information separately from AI-generated interpretation.
3. Analyze job descriptions using a local LLM.
4. Identify required skills, preferred skills, technology stack, responsibilities, employer pain points, business problems, expected deliverables, and seniority.
5. Compare jobs against user search criteria.
6. Calculate semantic similarity using embeddings.
7. Produce a transparent hybrid relevance score.
8. Generate a job-specific mini-project or POC.
9. Independently evaluate the generated POC against the original job requirements.
10. Persist searches, jobs, analyses, scores, and project proposals.
11. Export a final job-intelligence PDF report.

---

## Current Capabilities

Implemented:

- FastAPI application with OpenAPI/Swagger documentation.
- Ollama connectivity through a dedicated client abstraction.
- Manual job submission.
- Pydantic validation for job data.
- SQLite storage for jobs, analyses, relevance history, POC proposals, and evaluations.
- Structured job analysis using `gemma4:12b`.
- Separation of source facts from AI interpretation.
- Evidence-backed job analysis.
- Required vs preferred skill separation.
- Existing technology stack vs applicant requirement separation.
- Employer pain-point extraction.
- Business-problem extraction.
- Expected-deliverable extraction.
- Semantic relevance scoring using `nomic-embed-text`.
- Cosine similarity calculated in Python.
- Hybrid relevance scoring.
- Required and preferred skill matching.
- Work-type and hours-per-week constraint checks.
- Active-weight normalization for relevance scores.
- Structured POC generation using `gemma4:12b`.
- Job-specific architecture, features, implementation steps, demo scenario, and acceptance criteria.
- Independent POC evaluation using `qwen3:8b`.
- Local résumé storage and evidence-based skill and experience matching with revision suggestions.
- Import from pasted HTML and collect jobs through the public Greenhouse Job Board API.
- Next.js workspace, original FastAPI UI at `/ui`, and PDF report export from saved records.
- Synthetic evaluation dataset, shortlist calibration tools, and a single-pass POC revision CLI.
- Unit tests that avoid live Ollama calls by using dependency injection and fake clients.

---

## Architecture

```text
                       User Search Criteria
                               │
                               ▼
                         Manual Job Input
                               │
                               ▼
                           Job Model
                               │
                               ▼
                        gemma4:12b
                               │
                               ▼
                        JobAnalysisData
                               │
                    Python adds job_id
                               │
                               ▼
                          JobAnalysis
                               │
              ┌────────────────┴────────────────┐
              │                                 │
              ▼                                 ▼
      nomic-embed-text                  Deterministic Rules
              │                                 │
              ▼                                 ▼
     Semantic Similarity               Role / Skill / Work Match
              │                                 │
              └───────────────┬─────────────────┘
                              ▼
                     Hybrid Relevance
                              │
                              ▼
                        gemma4:12b
                              │
                              ▼
                       POCProposalData
                              │
                   Python adds metadata
                              │
                              ▼
                         POCProposal
```

The application deliberately divides responsibilities:

| Responsibility | Implementation |
|---|---|
| Job facts | Python + Pydantic |
| Job interpretation | `gemma4:12b` |
| Semantic similarity | `nomic-embed-text` + cosine similarity |
| Role matching | Python |
| Skill matching | Python |
| Work constraints | Python |
| Weighted scoring | Python |
| POC design | `gemma4:12b` |
| POC evaluation | `qwen3:8b` and Python coverage scoring |

---

## Technology Stack

| Component | Purpose |
|---|---|
| Python 3.11 | Application language |
| FastAPI | REST API |
| Next.js and React | Browser workspace |
| Uvicorn | Development ASGI server |
| Pydantic | Domain validation and structured LLM output |
| Ollama | Local LLM and embedding runtime |
| `gemma4:12b` | Job analysis and POC generation |
| `nomic-embed-text` | Semantic embeddings |
| NumPy | Vector calculations |
| `qwen3:8b` | Independent POC evaluator |
| SQLite and SQLAlchemy | Persistent local storage |
| ReportLab | PDF report generation |
| Pytest | Automated testing |

---

## Repository Structure

```text
job-intelligence/
├── app/
│   ├── main.py
│   ├── api/             # FastAPI routes
│   ├── db/              # SQLite engine and tables
│   ├── embeddings/      # Ollama embedding client
│   ├── evaluation/      # Evaluation and revision commands
│   ├── llm/             # Ollama clients and prompts
│   ├── models/          # Pydantic schemas
│   ├── reporting/       # PDF rendering
│   ├── repositories/   # Database operations
│   ├── scoring/        # Relevance calculations
│   ├── services/       # Workflow orchestration
│   ├── sources/        # HTML and Greenhouse adapters
│   └── web/            # Original FastAPI UI and assets
├── frontend/           # Next.js workspace
├── tests/              # Automated tests and fixtures
├── requirements.txt
└── README.md
```

---

## Development Phases

| Phase | Scope | Status |
|---:|---|---|
| 1 | FastAPI foundation and Ollama connectivity | Implemented |
| 2 | Job models and manual job ingestion | Implemented |
| 3 | Structured LLM job analysis | Implemented |
| 4 | Embeddings and semantic relevance | Implemented |
| 5 | Hybrid relevance engine | Implemented |
| 6 | Job-specific POC generator | Implemented |
| 7 | Independent POC evaluator | Implemented |
| 8 | SQLite persistence and job history | Implemented |
| 9 | Job-source abstraction and HTML parsing | Implemented |
| 10 | Authorized job-search integration | Greenhouse |
| 11 | PDF intelligence report generation | Implemented |
| 12 | Evaluation dataset and accuracy tuning | Synthetic dataset and calibration tooling |
| 13 | Controlled POC revision workflow | Single-pass CLI |
| 14 | Final cleanup and portfolio release | Planned |

---

# API Reference

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/health` | Verify FastAPI service status |
| `GET` | `/ollama/test` | Verify Ollama connectivity |
| `POST` | `/jobs/manual` | Save structured job fields or normalize pasted text with Ollama and save it |
| `POST` | `/jobs/from-html` | Import a job from pasted HTML |
| `POST` | `/jobs/search/greenhouse` | Search a Greenhouse job board |
| `POST` | `/jobs/import/greenhouse` | Save a Greenhouse posting |
| `GET` | `/jobs` | List stored jobs |
| `GET` | `/jobs/{job_id}` | Retrieve one job |
| `POST` | `/jobs/{job_id}/analyze` | Analyze a job with Gemma |
| `GET` | `/jobs/{job_id}/analysis` | Retrieve stored analysis |
| `POST` | `/jobs/{job_id}/semantic-relevance` | Calculate embedding similarity |
| `POST` | `/jobs/{job_id}/relevance` | Calculate hybrid relevance |
| `GET` | `/jobs/{job_id}/relevance-history` | Retrieve saved relevance runs |
| `GET` | `/resumes` | List saved résumé files |
| `POST` | `/resumes?filename=resume.pdf` | Import a résumé with a raw `application/octet-stream` request body |
| `GET` | `/resumes/{resume_id}/file` | Download the original résumé |
| `DELETE` | `/resumes/{resume_id}` | Remove a résumé and its saved comparisons |
| `POST` | `/jobs/{job_id}/resume-matches/{resume_id}` | Score and save a résumé comparison for an analyzed job |
| `GET` | `/jobs/{job_id}/resume-matches/{resume_id}` | Retrieve a saved résumé comparison |
| `POST` | `/jobs/{job_id}/poc` | Generate a job-specific POC |
| `GET` | `/jobs/{job_id}/poc` | Retrieve generated POC |
| `POST` | `/jobs/{job_id}/poc/evaluate` | Evaluate the latest saved POC |
| `GET` | `/jobs/{job_id}/poc/evaluation` | Retrieve the latest proposal's evaluation |
| `GET` | `/jobs/{job_id}/report.pdf` | Download a report from saved records |

To export an earlier saved proposal, supply its positive integer `proposal_id` as a query parameter on the PDF endpoint. The report uses that proposal’s analysis and evaluation.

---

# Example Workflow

## 1. Create a Job

```http
POST /jobs/manual
```

Supply raw text to normalize it with Ollama.

```json
{
  "text": "ML Engineer"
}
```

You can also supply structured job fields directly.

```json
{
  "title": "Python AI Backend Developer",
  "source_url": "https://example.com/jobs/python-ai",
  "company": "Example AI Company",
  "type_of_work": "full_time",
  "hours_per_week": 40,
  "salary": "$2000-$3000/month",
  "date_updated": "2026-09-27",
  "job_overview": "We are building an AI-powered document processing platform and need a Python developer to help complete our backend MVP. You will develop FastAPI endpoints, integrate local and cloud LLM APIs, improve our document ingestion pipeline, and implement semantic search using vector embeddings. Our current application uses a React frontend and PostgreSQL database. Experience with RAG systems is strongly preferred. The main challenge is improving the reliability of document extraction and producing accurate answers from uploaded documents."
}
```

The server generates `id` and `created_at`. These values are application-owned and are never delegated to the LLM.

---

# Structured Job Analysis

Analyze the job:

```http
POST /jobs/{job_id}/analyze
```

The analysis contains:

```text
role_category
role_summary
seniority
required_skills
preferred_skills
tech_stack
responsibilities
employer_pain_points
business_problem
expected_deliverables
evidence
```

The LLM does not create the complete `JobAnalysis` object directly.

```text
Gemma
  ↓
JobAnalysisData
  +
Python-controlled job_id
  ↓
JobAnalysis
```

This prevents application metadata from being fabricated by the model.

---

# Structured Output Reliability

`OllamaClient.generate_structured()`:

1. Generates a Pydantic JSON schema.
2. Includes the schema in the LLM prompt.
3. Passes the schema to Ollama structured output.
4. Uses temperature `0`.
5. Rejects empty responses before Pydantic parsing.
6. Validates returned JSON against the requested schema.

The defensive check is important because an empty Ollama response previously caused:

```text
Invalid JSON: EOF while parsing a value
```

The client now raises a clearer application exception instead of passing an empty string directly to Pydantic.

---

# Semantic Relevance

Phase 4 introduced semantic comparison using `nomic-embed-text`.

```text
Search query
     │
     ▼
Embedding vector

Normalized JobAnalysis
     │
     ▼
Embedding vector

Both vectors
     │
     ▼
Cosine similarity
```

Example request:

```http
POST /jobs/{job_id}/semantic-relevance
```

```json
{
  "query": "Python backend developer"
}
```

The semantic score is not a probability. It is a presentation of embedding similarity.

---

# Hybrid Relevance

Phase 5 combines multiple signals:

```text
Semantic relevance     50%
Role/title relevance   20%
Skill relevance        20%
Work constraints       10%
```

The system evaluates:

- semantic similarity
- role/title overlap
- required skill matches
- preferred skill matches
- work type
- hours per week

Example request:

```http
POST /jobs/{job_id}/relevance
```

```json
{
  "query": "Python backend developer",
  "required_skills": ["Python", "FastAPI"],
  "preferred_skills": ["PostgreSQL", "RAG"],
  "work_types": ["full_time"],
  "max_hours_per_week": 40
}
```

Missing user criteria are not treated as failed criteria. Only active scoring components contribute to the denominator.

---

# Job-Specific POC Generation

Phase 6 generates a deliberately small project based on:

```text
JobAnalysis
+
SearchCriteria
+
HybridRelevance
```

Endpoint:

```http
POST /jobs/{job_id}/poc
```

Example:

```json
{
  "criteria": {
    "query": "Python backend developer",
    "required_skills": ["Python", "FastAPI"],
    "preferred_skills": ["PostgreSQL", "RAG"],
    "work_types": ["full_time"],
    "max_hours_per_week": 40
  },
  "max_complexity": "small"
}
```

The generator returns structured fields including:

```text
project_name
objective
problem_statement
why_relevant
tech_stack
features
architecture
data_flow
implementation_steps
alignment
demo_scenario
acceptance_criteria
out_of_scope
complexity
```

Application-controlled metadata is added afterward:

```text
job_id
search_query
job_relevance_score
generated_by
```

For an AI document-processing job, the proposal may resemble:

```text
Document Intelligence API

PDF
 ↓
Text extraction
 ↓
Chunking
 ↓
Embeddings
 ↓
Semantic retrieval
 ↓
Local LLM
 ↓
Grounded answer
```

The generator is explicitly instructed not to create an unnecessary enterprise platform.

---

# Design Principles

## Facts and AI interpretation remain separate

`Job` represents source facts. `JobAnalysis` represents interpreted information.

## LLMs interpret; Python calculates

LLMs are used for job interpretation, employer pain-point interpretation, and POC design.

Python handles IDs, validation, storage, cosine similarity, skill matching, role matching, constraint evaluation, and weighted relevance.

## Generator and evaluator remain separate

Currently:

```text
gemma4:12b
   ↓
POC generation
```

The next phase will add:

```text
qwen3:8b
   ↓
Independent POC evaluation
```

## Project scope remains deliberately small

The app runs with FastAPI, Next.js, local Ollama models, and SQLite.

---

# Testing

Run:

```bash
python -m pytest -v
```

Current tests cover:

- manual job creation
- invalid job validation
- valid analysis models
- invalid seniority values
- cosine similarity
- semantic score conversion
- vector dimension errors
- role matching
- required skill matching
- preferred skill matching
- missing skill detection
- work constraints
- weight normalization
- hybrid relevance service
- job, analysis, relevance, proposal, and evaluation persistence
- HTML and Greenhouse imports
- PDF export and web routes
- dataset scoring, calibration, held-out evaluation, and POC revision

Normal unit tests should not depend on a running Ollama server. Production clients are replaced with fake clients during unit testing.

Check the Next.js frontend from the repository root with the following commands.

```bash
npm --prefix frontend run typecheck
npm --prefix frontend run build
```

## Run the evaluation tools

Run these commands from the repository root with the Python environment active. These tools report on a small synthetic benchmark and run separately from the workspace. The shell examples below use Bash or Zsh.

### Try the benchmark offline

1. Validate the default dataset and review its development and held-out case counts.

   ```bash
   python -m app.evaluation.dataset
   ```

2. Generate demo predictions and score them. This uses fixture-derived data to exercise the scorer and produces extraction, ranking, and POC coverage metrics.

   ```bash
   mkdir -p eval_runs/readme-demo
   python -m app.evaluation.score_run --make-demo > eval_runs/readme-demo/predictions.json
   python -m app.evaluation.score_run --predictions eval_runs/readme-demo/predictions.json
   ```

### Capture, calibrate, and check a live baseline

1. Start Ollama with the configured models and use a fresh output directory. Capture a development run with the application's existing hybrid scorer. The model and revision flags record the configuration in the run. Keep the same terminal for the remaining commands so `run_dir` stays set.

   ```bash
   run_dir=eval_runs/first-pass
   mkdir -p "$run_dir"
   python -m app.evaluation.capture_baseline \
     --run-id local-baseline \
     --ranker app.services.hybrid_relevance_service:hybrid_relevance_service.calculate \
     --analyzer-model gemma4:12b \
     --embedding-model nomic-embed-text:latest \
     --evaluator-model qwen3:8b \
     --revision "$(git rev-parse HEAD)" \
     --out "$run_dir/dev.json"
   ```

2. Score the saved predictions and calibrate a candidate shortlist threshold once the development run reports `complete=True`.

   ```bash
   python -m app.evaluation.score_run --predictions "$run_dir/dev.json"
   python -m app.evaluation.calibrate_shortlist \
     --predictions "$run_dir/dev.json" --out "$run_dir/calibration.json"
   ```

3. Review the candidate threshold in `calibration.json`. Record the file's SHA-256 before running the held-out cases. Confirm the Python version, code revision, and models match the baseline before using `--confirm-config`.

   ```bash
   frozen_sha=$(python -c 'import hashlib, pathlib, sys; print(hashlib.sha256(pathlib.Path(sys.argv[1]).read_bytes()).hexdigest())' "$run_dir/calibration.json")
   python -m app.evaluation.check_holdout \
     --baseline "$run_dir/dev.json" \
     --calibration "$run_dir/calibration.json" \
     --frozen-sha256 "$frozen_sha" \
     --capture --confirm-config --run-id local-holdout \
     --predictions-out "$run_dir/holdout-predictions.json" \
     --out "$run_dir/holdout-report.json"
   ```

4. Read `holdout-report.json` for the status, checks, and per-job decisions. To score the same held-out predictions again without inference, repeat the command with `--predictions "$run_dir/holdout-predictions.json"` in place of `--capture`, `--confirm-config`, `--run-id`, and `--predictions-out`. Choose a fresh output filename.

### Try a single proposal revision

1. In the workspace, generate and evaluate a proposal, then download its PDF. Copy the job UUID from the first page and the numeric **Proposal id** from **Provenance and limitations**.
2. With Ollama running, replace the placeholders below and choose a new JSON output path.

   ```bash
   mkdir -p eval_runs
   python -m app.evaluation.revise_poc \
     --job-id 'JOB_UUID_FROM_REPORT' \
     --proposal-id 'PROPOSAL_ID_FROM_REPORT' \
     --revision-model gemma4:12b \
     --out eval_runs/proposal-revision.json
   ```

3. Open the JSON report to review the selected gap, proposed edit, and comparison when a candidate is produced. The command writes a review report and reads the saved proposal and evaluation from SQLite.

---

# Current Storage Model

The app stores records in `data/job_intelligence.db`. Jobs and saved results persist across restarts. The latest job analysis is updated in place, while relevance runs and POC proposals are saved as separate records. POC evaluations are linked to the specific proposal they scored.

---

# Known Issues and Limitations

- Synchronous LLM requests block until local inference completes.
- The small synthetic evaluation dataset supports development checks. It gives limited evidence about performance on real job listings.
- Skill aliases currently cover only limited equivalent terms.
- The API is intended for local use and lacks authentication and multi-user isolation.

Do not interpret a relevance score such as `91.42` as a 91.42% probability that a job is suitable.

---

# Troubleshooting

| What you see | What to do |
|---|---|
| The workspace shows **API offline** | Open `/health` on FastAPI, confirm `FASTAPI_URL` if you use a custom address, and click the connection button again. |
| Normalization, analysis, scoring, or evaluation fails | Confirm Ollama is running and check the relevant model with `ollama list`. For normalization and analysis, use `/ollama/test` in Swagger to check the Gemma connection. |
| **Analyze job** is disabled | Enter 2–20,000 characters of text and wait for any current operation to finish. If a save is unconfirmed, check **Saved jobs** first. |
| **Calculate score** or **Generate proposal** is disabled | Open the target job, complete its analysis, and enter at least two characters for the query or search focus. For a proposal, check whether one is already saved. |
| Proposal evaluation fails for a title-only job | A proposal evaluation needs requirements to assess. Paste the fuller posting, analyze it, and generate a new proposal for that record. |
| HTML import reports multiple postings | Choose **JSON-LD JobPosting** and provide the zero-based **Job index** for the posting you want. |

## `ModuleNotFoundError: No module named 'app'`

Run tests from the repository root:

```bash
python -m pytest -v
```

## `Invalid JSON: EOF while parsing a value`

This means Pydantic received an empty string from the LLM response.

The current client should check:

```python
content = (response.message.content or "").strip()
```

before calling:

```python
schema.model_validate_json(content)
```

## Relevance weight validation error

Weights must satisfy:

```python
weight: float = Field(gt=0.0, le=1.0)
```

Example valid weights:

```text
0.50
0.20
0.20
0.10
```

---

# Current End-to-End Flow

```text
1. Submit job
       ↓
2. Validate job
       ↓
3. Analyze job using Gemma
       ↓
4. Extract structured requirements
       ↓
5. Generate embeddings
       ↓
6. Calculate semantic relevance
       ↓
7. Match role and skills
       ↓
8. Evaluate work constraints
       ↓
9. Calculate hybrid relevance
       ↓
10. Generate interview POC
       ↓
11. Evaluate the saved POC with Qwen
       ↓
12. Export a PDF report from saved records
```

This is the current working pipeline.

---

# Independent POC Evaluation

The app evaluates a saved proposal using the analysis captured when that proposal was generated:

```text
Generated POC
    │
    ├──────────── Job Requirements
    │
    ▼
qwen3:8b
    │
    ▼
Independent Evaluation
    │
    ├── Covered requirements
    ├── Partially covered requirements
    ├── Missing requirements
    ├── Irrelevant complexity
    └── Evaluation explanation
```

The app combines deterministic technology coverage with the evaluator output to calculate a separate POC relevance score.

---

# Future Roadmap

```text
Phase 14  Final cleanup and portfolio release
```

---

# Responsible Use

The system is intended as a decision-support and learning tool.

LLM-generated analysis can omit requirements, misclassify technologies, over-interpret employer wording, misunderstand implicit business needs, or generate an inappropriate project proposal.

Structured output guarantees format, not truth.

Important conclusions should remain traceable to the original job description through evidence fields.

Any future automated job-board integration must respect the source's terms, access controls, and applicable law.

---

# Version History

## `0.6.0`

- Added structured POC schemas.
- Added `POCGenerator`.
- Added `POCService`.
- Added POC generation and retrieval endpoints.
- Added job-specific features, architecture, implementation steps, demo scenario, and acceptance criteria.
- Added application-controlled POC metadata.
- Added POC unit tests using fake LLM clients.

## `0.5.0`

- Added hybrid relevance scoring.
- Added `SearchCriteria`.
- Added role matching.
- Added required and preferred skill matching.
- Added work-type and hours constraints.
- Added active-weight normalization.
- Added hybrid relevance endpoint.

## `0.4.0`

- Added embedding support using `nomic-embed-text`.
- Added cosine similarity.
- Added semantic relevance scoring.
- Added normalized job-document generation.
- Added semantic relevance endpoint.

## `0.3.1`

- Improved structured-output error handling.
- Added empty Ollama response detection.
- Split `JobAnalysisData` from application-owned `JobAnalysis`.
- Removed LLM ownership of `job_id`.

## `0.3.0`

- Added structured job analysis.
- Added evidence models.
- Added `JobAnalyzer`.
- Added analysis creation and retrieval endpoints.

## `0.2.0`

- Added job domain models.
- Added manual job ingestion.
- Added in-memory job storage.
- Added job retrieval endpoints.

## `0.1.0`

- Added FastAPI application foundation.
- Added health endpoint.
- Added Ollama connectivity.
- Added local `OllamaClient` abstraction.
