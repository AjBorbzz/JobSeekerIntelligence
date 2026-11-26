from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, Field

ResumeCriterionKind = Literal["required_skill", "preferred_skill", "experience"]
ResumeMatchStatus = Literal["matched", "partial", "not_evidenced"]


class ResumeSummary(BaseModel):
    id: UUID
    filename: str
    created_at: datetime
    size_bytes: int


class ResumeCriterion(BaseModel):
    id: str
    kind: ResumeCriterionKind
    requirement: str


class ResumeAssessment(ResumeCriterion):
    status: ResumeMatchStatus
    evidence: list[str]
    explanation: str


class ResumeRecommendation(BaseModel):
    criterion_id: str
    guidance: str


class ResumeMatch(BaseModel):
    resume_id: UUID
    job_id: UUID
    evaluated_at: datetime
    model: str
    overall_score: float = Field(ge=0, le=100)
    skill_score: float | None = Field(ge=0, le=100)
    experience_score: float | None = Field(ge=0, le=100)
    assessments: list[ResumeAssessment]
    recommendations: list[ResumeRecommendation]
