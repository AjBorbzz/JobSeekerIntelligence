from uuid import uuid4

import pytest
from fastapi.testclient import TestClient

from app.llm.job_normalizer import JobNormalizer
from app.main import app
from app.models.schemas import JobFacts
from app.services.job_service import job_service


client = TestClient(app)


def test_create_job():
    payload = {
        "title": "Python Developer",
        "source_url": "https://example.com/job/123",
        "company": "Example Company",
        "type_of_work": "full_time",
        "hours_per_week": 40,
        "salary": "$2000/month",
        "date_updated": "2026-09-17",
        "job_overview": (
            "We need a Python developer experienced with "
            "FastAPI, PostgreSQL, APIs, and backend systems."
        ),
    }

    response = client.post(
        "/jobs/manual",
        json=payload,
    )

    assert response.status_code == 201

    data = response.json()

    assert data["title"] == "Python Developer"
    assert data["hours_per_week"] == 40
    assert "id" in data
    assert "created_at" in data


def test_invalid_hours():
    payload = {
        "title": "Python Developer",
        "hours_per_week": 200,
        "job_overview": (
            "A sufficiently long job description "
            "used specifically for validation testing."
        ),
    }

    response = client.post(
        "/jobs/manual",
        json=payload,
    )

    assert response.status_code == 422


def test_pasted_job_normalizes_and_saves_source(monkeypatch):
    class Model:
        def generate_structured(self, *, prompt, schema, system_prompt):
            assert schema is JobFacts
            assert "Northstar Studio" in prompt
            assert "only when explicitly stated" in system_prompt
            return schema(title="Data Analyst", company="Northstar Studio", type_of_work="part_time")

    monkeypatch.setattr(job_service, "normalizer", JobNormalizer(Model()))
    text = "Data Analyst at Northstar Studio. This is a part-time role."
    response = client.post("/jobs/manual", json={"text": f"  {text}\n"})

    assert response.status_code == 201
    saved = response.json()
    assert saved["title"] == "Data Analyst"
    assert saved["company"] == "Northstar Studio"
    assert saved["type_of_work"] == "part_time"
    assert saved["hours_per_week"] is None
    assert saved["job_overview"] == text
    assert client.get(f"/jobs/{saved['id']}").json() == saved


def test_pasted_role_can_be_shorter_than_structured_description(monkeypatch):
    monkeypatch.setattr(job_service.normalizer, "normalize", lambda text: JobFacts(title=text))

    response = client.post("/jobs/manual", json={"text": "ML Engineer"})

    assert response.status_code == 201
    assert response.json()["job_overview"] == "ML Engineer"
    assert response.json()["type_of_work"] == "unknown"
    assert client.post("/jobs/manual", json={"title": "ML Engineer", "job_overview": "ML Engineer"}).status_code == 422


def test_pasted_job_is_not_saved_if_ollama_is_unavailable(monkeypatch):
    def unreachable(text):
        raise ConnectionError("Ollama offline")

    monkeypatch.setattr(job_service.normalizer, "normalize", unreachable)
    assert client.post("/jobs/manual", json={"text": "ML Engineer"}).status_code == 503
    assert client.get("/jobs").json() == []


@pytest.mark.parametrize(("route", "payload", "query_location"), [
    ("semantic-relevance", {"query": " \t "}, ["body", "query"]),
    ("relevance", {"query": " \t "}, ["body", "query"]),
    ("poc", {"criteria": {"query": " \t "}}, ["body", "criteria", "query"]),
])
def test_reject_whitespace_only_query(route, payload, query_location):
    response = client.post(f"/jobs/{uuid4()}/{route}", json=payload)

    assert response.status_code == 422
    assert response.json()["detail"][0]["loc"] == query_location
