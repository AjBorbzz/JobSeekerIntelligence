from fastapi import FastAPI
from app.llm.client import OllamaClient
from app.api.jobs import router as jobs_router
from app.api.job_imports import router as job_import_router

from app.api.job_collection import router as job_collection_router
from app.api.reports import router as reports_router
from app.web_ui import register_web_ui

app = FastAPI(
    title="Job Intelligence",
    description="Local AI-powered job intelligence and POC generation system",
    version="0.1.0",
)

register_web_ui(app)

app.include_router(jobs_router)
app.include_router(job_import_router)
app.include_router(job_collection_router)
app.include_router(reports_router)

@app.get("/health")
def health_check():
    return {
        "status": "ok",
        "service": "job-intelligence",
    }

@app.get("/ollama/test")
def test_ollama():
    client = OllamaClient()
    response = client.generate("Respond with exactly: Ollama READY")

    return {
        "model": client.model,
        "response": response
    }

