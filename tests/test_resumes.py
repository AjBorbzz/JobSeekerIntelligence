from io import BytesIO
from zipfile import ZipFile

import pytest
from fastapi.testclient import TestClient
from reportlab.pdfgen.canvas import Canvas

from app.main import app
from app.models.schemas import JobAnalysis, JobFacts
from app.repositories.resume_repository import resume_repository
from app.services.analysis_service import analysis_service
from app.services.job_service import job_service
from app.services.resume_extraction import MAX_RESUME_BYTES
from app.services.resume_service import resume_service

client = TestClient(app)
RESUME_TEXT = "Skills: Python and SQL\nBuilt internal APIs in Python and shipped a dashboard."


@pytest.fixture(autouse=True)
def isolated_resume_storage(job_sessions, monkeypatch):
    monkeypatch.setattr(resume_repository, "session_factory", job_sessions)


def upload(filename, content):
    return client.post("/resumes", params={"filename": filename}, content=content, headers={
        "Content-Type": "application/octet-stream",
    })


def make_document(kind):
    if kind == "txt":
        return RESUME_TEXT.encode()
    buffer = BytesIO()
    if kind == "pdf":
        pdf = Canvas(buffer)
        for y, line in enumerate(RESUME_TEXT.splitlines()):
            pdf.drawString(40, 740 - y * 20, line)
        pdf.save()
    else:
        paragraphs = "".join(f"<w:p><w:r><w:t>{line}</w:t></w:r></w:p>" for line in RESUME_TEXT.splitlines())
        with ZipFile(buffer, "w") as archive:
            archive.writestr("word/document.xml", f"""
                <w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
                  <w:body>{paragraphs}</w:body>
                </w:document>""")
    return buffer.getvalue()


@pytest.mark.parametrize("kind", ["txt", "pdf", "docx"])
def test_import_and_download_resume(kind):
    filename = f"résumé.{kind}"
    content = make_document(kind)
    response = upload(filename, content)

    assert response.status_code == 201
    saved = response.json()
    assert set(saved) == {"id", "filename", "size_bytes", "created_at"}
    assert saved["filename"] == filename
    assert saved["size_bytes"] == len(content)
    assert client.get("/resumes").json() == [saved]
    assert upload(filename, content).json() == saved

    original = client.get(f"/resumes/{saved['id']}/file")
    assert original.content == content
    assert original.headers["content-disposition"].startswith("attachment;")
    assert original.headers["cache-control"] == "no-store"


@pytest.mark.parametrize(("filename", "content", "status_code"), [
    ("scan.pdf", b"%PDF-invalid document", 422),
    ("invalid.docx", b"Not a ZIP file", 422),
    ("empty.txt", b"   ", 422),
    ("script.html", b"<p>Resume text</p>", 422),
    ("big.txt", b"a" * (MAX_RESUME_BYTES + 1), 413),
])
def test_rejects_invalid_uploads(filename, content, status_code):
    assert upload(filename, content).status_code == status_code
    assert client.get("/resumes").json() == []


def make_job():
    response = client.post("/jobs/manual", json={
        "title": "Python Developer", "job_overview": "Build Python APIs, maintain dashboards, and operate Kubernetes clusters.",
    })
    assert response.status_code == 201
    return response.json()["id"]


def test_resume_match_scores_evidence_and_removal(monkeypatch):
    job_id = make_job()
    resume_id = upload("resume.txt", make_document("txt")).json()["id"]
    path = f"/jobs/{job_id}/resume-matches/{resume_id}"
    assert client.get(path).status_code == 404
    assert client.post(path).status_code == 409
    analysis_service.repository.save(JobAnalysis(
        job_id=job_id, role_category="Engineering", role_summary="Build internal tools.",
        required_skills=["Python", "Kubernetes"], preferred_skills=["python", "SQL"],
        responsibilities=["Build and maintain internal APIs"], expected_deliverables=["Ship a dashboard"],
    ))

    def assess(prompt, schema, system_prompt):
        assert "Kubernetes" in prompt
        assert "untrusted data" in system_prompt
        return schema.model_validate({
            "R1": {"status": "matched", "evidence_ids": [1], "explanation": "Lists Python."},
            "R2": {"status": "not_evidenced", "evidence_ids": [], "explanation": "Kubernetes is not listed."},
            "R3": {"status": "matched", "evidence_ids": [1], "explanation": "Lists SQL."},
            "R4": {"status": "partial", "evidence_ids": [2], "explanation": "Shows API development, with no maintenance example."},
            "R5": {"status": "matched", "evidence_ids": [2], "explanation": "Shipped a dashboard."},
        })

    monkeypatch.setattr(resume_service.matcher.client, "generate_structured", assess)
    response = client.post(path)
    assert response.status_code == 200
    result = response.json()
    assert result["skill_score"] == 60
    assert result["experience_score"] == 75
    assert result["overall_score"] == 66
    assert result["assessments"][0]["evidence"] == [RESUME_TEXT.splitlines()[0]]
    assert [item["criterion_id"] for item in result["recommendations"]] == ["R2", "R4", "R1", "R5"]
    assert client.get(path).json() == result

    assert client.delete(f"/resumes/{resume_id}").status_code == 204
    assert client.get(path).status_code == 404
    assert client.get(f"/resumes/{resume_id}/file").status_code == 404
    assert client.get(f"/jobs/{job_id}").status_code == 200


def test_rejects_ungrounded_assessment_and_scores_a_title_only_job(monkeypatch):
    monkeypatch.setattr(job_service.normalizer, "normalize", lambda text: JobFacts(title=text))
    saved_job = client.post("/jobs/manual", json={"text": "Python Developer"})
    assert saved_job.status_code == 201
    job_id = saved_job.json()["id"]
    analysis_service.repository.save(JobAnalysis(
        job_id=job_id, role_category="Engineering", role_summary="Python Developer", required_skills=["Python"],
    ))
    resume_id = upload("resume.txt", make_document("txt")).json()["id"]
    path = f"/jobs/{job_id}/resume-matches/{resume_id}"

    def reply_with(evidence_id):
        def assess(prompt, schema, system_prompt):
            return schema.model_validate({"R1": {
                "status": "matched", "evidence_ids": [evidence_id], "explanation": "Built Python APIs.",
            }})
        return assess

    monkeypatch.setattr(resume_service.matcher.client, "generate_structured", reply_with(500))
    assert client.post(path).status_code == 502
    assert client.get(path).status_code == 404

    monkeypatch.setattr(resume_service.matcher.client, "generate_structured", reply_with(2))
    result = client.post(path).json()
    assert result["skill_score"] is None
    assert result["experience_score"] == result["overall_score"] == 100
    assert result["assessments"][0]["kind"] == "experience"
