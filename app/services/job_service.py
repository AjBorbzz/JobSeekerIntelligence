from datetime import datetime, timezone
from uuid import UUID, uuid4

from app.llm.job_normalizer import JobNormalizer
from app.models.schemas import Job, JobCreate
from app.repositories.job_repository import JobRepository


class JobService:
    def __init__(self, repository: JobRepository | None = None, normalizer: JobNormalizer | None = None):
        self.repository = repository if repository is not None else JobRepository()
        self.normalizer = normalizer if normalizer is not None else JobNormalizer()

    def create_job(self, job_data: JobCreate,) -> Job:
        return self._save_job(job_data.model_dump())

    def create_from_text(self, text: str) -> Job:
        facts = self.normalizer.normalize(text)
        return self._save_job(facts.model_dump() | {"job_overview": text})

    def _save_job(self, fields: dict) -> Job:
        job = Job(
            id=uuid4(),
            created_at=datetime.now(timezone.utc),
            **fields,
        )
        return self.repository.add(job)

    def get_job(self, job_id: UUID,) -> Job | None:
        return self.repository.get(job_id)

    def list_jobs(self) -> list[Job]:
        return self.repository.list()

job_service = JobService()
