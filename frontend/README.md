# Job Intelligence frontend

This Next.js workspace uses the existing FastAPI API and SQLite database. The sidebar links to job analysis, saved jobs, relevance scoring, proof-of-concept proposals and evaluations, and job imports.

## Run locally

Start FastAPI from the repository root in the activated Python environment. Start Ollama and ensure `gemma4:12b` is installed for job analysis and proposals. The relevance and proposal evaluation features also use `nomic-embed-text` and `qwen3:8b`, respectively.

```sh
python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

In a second terminal with Node.js 20.9 or later, run the frontend from the repository root.

```sh
cd frontend
npm ci
npm run dev
```

Open [Job Intelligence](http://127.0.0.1:3000). To use a different FastAPI address, copy `.env.example` to `.env.local` in this directory and set `FASTAPI_URL` before running Next.js. Set the same variable when building for production. Next.js forwards API requests to FastAPI from its server, so browser requests use the frontend origin.

## Manual job workflow

Paste a role title or a description into the Analyze job workspace. `POST /jobs/manual` accepts `{"text":"ML Engineer"}` as well as the existing structured job payload. Ollama extracts structured job facts and FastAPI saves them with the source text. The frontend then uses `POST /jobs/{id}/analyze` to retrieve and save the role summary, skills, responsibilities, and supporting excerpts.

If analysis fails after saving, use **Analyze saved job** to retry against the same record. A title alone supplies limited evidence about a role. Paste the full description for a more detailed analysis.

## Checks and production build

```sh
npm run typecheck
npm run build
npm start
```
