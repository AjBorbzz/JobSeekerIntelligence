from datetime import datetime, timezone
from hashlib import sha256
from uuid import UUID, uuid4

from sqlalchemy import delete, select
from sqlalchemy.dialects.sqlite import insert
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, sessionmaker

from app.db.database import SessionLocal
from app.db.models import ResumeMatchRecord, ResumeRecord
from app.models.resume import ResumeMatch, ResumeSummary


class ResumeNotFound(LookupError):
    pass


class ResumeRepository:
    def __init__(self, session_factory: sessionmaker[Session] = SessionLocal):
        self.session_factory = session_factory

    def add(self, filename: str, content: bytes, text: str) -> ResumeSummary:
        digest = sha256(content).hexdigest()
        statement = insert(ResumeRecord).values(
            id=str(uuid4()), filename=filename, created_at=datetime.now(timezone.utc).isoformat(),
            size_bytes=len(content), content_sha256=digest, content=content, extracted_text=text,
        ).on_conflict_do_nothing(index_elements=[ResumeRecord.content_sha256])
        with self.session_factory.begin() as session:
            session.execute(statement)
            record = session.scalars(select(ResumeRecord).where(ResumeRecord.content_sha256 == digest)).one()
            return ResumeSummary.model_validate(record, from_attributes=True)

    def list(self) -> list[ResumeSummary]:
        with self.session_factory() as session:
            records = session.scalars(select(ResumeRecord).order_by(ResumeRecord.created_at.desc(), ResumeRecord.id))
            return [ResumeSummary.model_validate(record, from_attributes=True) for record in records]

    def original(self, resume_id: UUID) -> tuple[str, bytes]:
        with self.session_factory() as session:
            row = session.execute(select(ResumeRecord.filename, ResumeRecord.content).where(ResumeRecord.id == str(resume_id))).one_or_none()
            if row is None:
                raise ResumeNotFound("Résumé not found.")
            return row.filename, row.content

    def text(self, resume_id: UUID) -> str:
        with self.session_factory() as session:
            text = session.scalar(select(ResumeRecord.extracted_text).where(ResumeRecord.id == str(resume_id)))
            if text is None:
                raise ResumeNotFound("Résumé not found.")
            return text

    def remove(self, resume_id: UUID) -> None:
        with self.session_factory.begin() as session:
            result = session.execute(delete(ResumeRecord).where(ResumeRecord.id == str(resume_id)))
            if not result.rowcount:
                raise ResumeNotFound("Résumé not found.")

    def save_match(self, match: ResumeMatch) -> ResumeMatch:
        statement = insert(ResumeMatchRecord).values(
            resume_id=str(match.resume_id), job_id=str(match.job_id), payload=match.model_dump(mode="json"),
        )
        try:
            with self.session_factory.begin() as session:
                session.execute(statement.on_conflict_do_update(
                    index_elements=[ResumeMatchRecord.resume_id, ResumeMatchRecord.job_id],
                    set_={"payload": statement.excluded.payload},
                ))
        except IntegrityError:
            # A user may remove the résumé while a match is running.
            with self.session_factory() as session:
                if session.get(ResumeRecord, str(match.resume_id)) is None:
                    raise ResumeNotFound("The résumé was removed during analysis.") from None
            raise
        return match

    def get_match(self, job_id: UUID, resume_id: UUID) -> ResumeMatch | None:
        with self.session_factory() as session:
            record = session.get(ResumeMatchRecord, (str(resume_id), str(job_id)))
            return ResumeMatch.model_validate(record.payload) if record is not None else None


resume_repository = ResumeRepository()
