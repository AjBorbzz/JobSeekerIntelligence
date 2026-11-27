from typing import Annotated
from urllib.parse import quote
from uuid import UUID

import httpx
from fastapi import APIRouter, HTTPException, Query, Request, Response, status
from ollama import ResponseError
from starlette.concurrency import run_in_threadpool

from app.llm.client import OllamaStructuredOutputError
from app.models.resume import ResumeMatch, ResumeSummary
from app.repositories.resume_repository import ResumeNotFound, resume_repository
from app.services.analysis_service import analysis_service
from app.services.job_service import job_service
from app.services.resume_extraction import MAX_RESUME_BYTES, ResumeFileError
from app.services.resume_service import ResumeCriteriaError, resume_service

router = APIRouter(tags=["résumés"])
PRIVATE_HEADERS = {"Cache-Control": "no-store"}
MATCH_PATH = "/jobs/{job_id}/resume-matches/{resume_id}"


@router.get("/resumes", response_model=list[ResumeSummary])
def list_resumes(response: Response) -> list[ResumeSummary]:
    response.headers.update(PRIVATE_HEADERS)
    return resume_repository.list()


@router.post(
    "/resumes", response_model=ResumeSummary, status_code=status.HTTP_201_CREATED,
    openapi_extra={"requestBody": {"required": True, "content": {
        "application/octet-stream": {"schema": {"type": "string", "format": "binary"}},
    }}},
)
async def upload_resume(
    request: Request, response: Response, filename: Annotated[str, Query(min_length=1, max_length=200)],
) -> ResumeSummary:
    content_type = request.headers.get("content-type", "").partition(";")[0].strip().lower()
    if content_type != "application/octet-stream":
        raise HTTPException(415, "Send the file as application/octet-stream.")
    content = bytearray()
    async for chunk in request.stream():
        if len(content) + len(chunk) > MAX_RESUME_BYTES:
            raise HTTPException(413, "Choose a résumé file of 5 MB or smaller.")
        content.extend(chunk)
    try:
        resume = await run_in_threadpool(resume_service.import_file, filename, bytes(content))
    except ResumeFileError as exc:
        raise HTTPException(422, str(exc)) from exc
    response.headers.update(PRIVATE_HEADERS)
    return resume


@router.get("/resumes/{resume_id}/file", response_class=Response)
def download_resume(resume_id: UUID) -> Response:
    try:
        filename, content = resume_repository.original(resume_id)
    except ResumeNotFound as exc:
        raise HTTPException(404, str(exc)) from exc
    return Response(content, media_type="application/octet-stream", headers={
        **PRIVATE_HEADERS,
        "Content-Disposition": f"attachment; filename*=UTF-8''{quote(filename, safe='')}",
        "X-Content-Type-Options": "nosniff",
    })


@router.delete("/resumes/{resume_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_resume(resume_id: UUID) -> Response:
    try:
        resume_repository.remove(resume_id)
    except ResumeNotFound as exc:
        raise HTTPException(404, str(exc)) from exc
    return Response(status_code=204, headers=PRIVATE_HEADERS)


@router.get(MATCH_PATH, response_model=ResumeMatch)
def get_resume_match(job_id: UUID, resume_id: UUID, response: Response) -> ResumeMatch:
    match = resume_repository.get_match(job_id, resume_id)
    if match is None:
        raise HTTPException(404, "No saved match for this résumé and job.")
    response.headers.update(PRIVATE_HEADERS)
    return match


@router.post(MATCH_PATH, response_model=ResumeMatch)
def match_resume(job_id: UUID, resume_id: UUID, response: Response) -> ResumeMatch:
    job = job_service.get_job(job_id)
    if job is None:
        raise HTTPException(404, "Job not found.")
    analysis = analysis_service.get_analysis(job_id)
    if analysis is None:
        raise HTTPException(409, "Analyze the saved job before matching a résumé.")
    try:
        result = resume_service.match(job, analysis, resume_id)
    except ResumeNotFound as exc:
        raise HTTPException(404, str(exc)) from exc
    except ResumeCriteriaError as exc:
        raise HTTPException(422, str(exc)) from exc
    except (ConnectionError, httpx.RequestError) as exc:
        raise HTTPException(503, "Cannot reach Ollama. Start it and try again.") from exc
    except ResponseError as exc:
        if exc.status_code == 404:
            detail = "Ollama could not find gemma4:12b. Run `ollama pull gemma4:12b` and try again."
        elif "context length" in exc.error.casefold():
            detail = "The résumé and job criteria exceeded Ollama’s context limit. Try a shorter résumé or a more focused posting."
        else:
            detail = "Ollama rejected the comparison request. Check the Ollama server log for the reason."
        raise HTTPException(502, detail) from None
    except OllamaStructuredOutputError:
        raise HTTPException(502, "Ollama returned an incomplete or invalid comparison. Retry the comparison.") from None
    response.headers.update(PRIVATE_HEADERS)
    return result
