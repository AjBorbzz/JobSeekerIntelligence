from datetime import date, datetime
from enum import Enum
from typing import Annotated
from uuid import UUID

from pydantic import AfterValidator, BaseModel, Field, StringConstraints


class WorkType(str, Enum):
    FULL_TIME = "full_time"
    PART_TIME = "part_time"
    FREELANCE = "freelance"
    CONTRACT = "contract"
    UNKNOWN = "unknown"

class JobFacts(BaseModel):
    title: str = Field(min_length=2, max_length=200)
    source_url: str | None = None
    company: str | None = Field(default=None, max_length=200)
    type_of_work: WorkType = WorkType.UNKNOWN
    hours_per_week: float | None = Field(default=None, ge=0,le=168)
    salary: str | None = None 
    date_updated: date | None = None 


class JobCreate(JobFacts):
    job_overview: str = Field(min_length=20,)


class PastedJobRequest(BaseModel):
    text: Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=20_000)]


# Job stored inside our application
class Job(JobCreate):
    # A pasted source can consist of only a role title.
    job_overview: str = Field(min_length=2)
    id: UUID
    created_at: datetime


class SeniorityLevel(str, Enum):
    INTERN = "intern"
    JUNIOR = "junior"
    MID = "mid"
    SENIOR = "senior"
    LEAD = "lead"
    UNKNOWN = "unknown"

class EvidenceCategory(str, Enum):
    REQUIRED_SKILL = "required_skill"
    PREFERRED_SKILL = "preferred_skill"
    TECH_STACK = "tech_stack"
    RESPONSIBILITY = "responsibility"
    PAIN_POINT = "pain_point"
    DELIVERABLE = "deliverable"
    SENIORITY = "seniority"
    BUSINESS_PROBLEM = "business_problem"


class AnalysisEvidence(BaseModel):
    category: EvidenceCategory
    claim: str = Field(min_length=2, max_length=300)
    source_text: str = Field(min_length=2, max_length=500)


class JobAnalysisData(BaseModel):
    role_category: str
    role_summary: str
    seniority: SeniorityLevel = SeniorityLevel.UNKNOWN

    required_skills: list[str] = Field(default_factory=list)
    preferred_skills: list[str] = Field(default_factory=list)
    tech_stack: list[str] = Field(default_factory=list)
    responsibilities: list[str] = Field(default_factory=list)
    employer_pain_points: list[str] = Field(default_factory=list)

    business_problem: str | None = None

    expected_deliverables: list[str] = Field(default_factory=list)
    evidence: list[AnalysisEvidence] = Field(default_factory=list)


class JobAnalysis(JobAnalysisData):
    job_id: UUID


def require_nonblank_query(value: str) -> str:
    if not value.strip():
        raise ValueError("Search query cannot be blank")
    return value


SearchQuery = Annotated[str, Field(min_length=2, max_length=300), AfterValidator(require_nonblank_query)]


class SemanticRelevanceRequest(BaseModel):
    query: SearchQuery


class SemanticRelevance(BaseModel):
    job_id: UUID
    query: str 
    embedding_model: str 
    cosine_similarity: float = Field(ge=-1.0,le=1.0)
    semantic_score: float = Field(ge=0.0, le=100.0,)


class SearchCriteria(BaseModel):
    query: SearchQuery
    required_skills: list[str] = Field(default_factory=list)
    preferred_skills: list[str] = Field(default_factory=list)
    work_types: list[WorkType] = Field(default_factory=list)
    max_hours_per_week: float | None = Field(default=None, ge=1, le=168)


class RelevanceComponent(BaseModel):
    name: str 
    score: float = Field(ge=0.0, le=100.0)
    weight: float = Field(gt=0.0, le=1.0)
    details: list[str] = Field(default_factory=list)


class HybridRelevance(BaseModel):
    job_id: UUID
    query: str
    overall_score: float = Field(ge=0.0, le=100.0)
    components: list[RelevanceComponent]

    matched_required_skills: list[str] = Field(default_factory=list)
    missing_required_skills: list[str] = Field(default_factory=list)

    matched_preferred_skills: list[str] = Field(default_factory=list)
    missing_preferred_skills: list[str] = Field(default_factory=list)

    constraint_notes: list[str] = Field(default_factory=list)

class POCComplexity(str, Enum):
    MINI = "mini"
    SMALL = "small"
    MEDIUM = "medium"


class POCFeature(BaseModel):
    name: str
    description: str
    job_relevance: str


class POCArchitectureComponent(BaseModel):
    name: str
    responsibility: str
    technologies: list[str] = Field(default_factory=list)


class POCImplementationStep(BaseModel):
    order: int = Field(ge=1)
    title: str
    description: str


class POCAlignment(BaseModel):
    job_requirement: str
    project_evidence: str


class POCProposalData(BaseModel):
    project_name: str
    objective: str
    problem_statement: str
    why_relevant: str

    tech_stack: list[str] = Field(default_factory=list)
    features: list[POCFeature] = Field(default_factory=list)
    architecture: list[POCArchitectureComponent] = Field(default_factory=list)
    data_flow: list[str] = Field(default_factory=list)

    implementation_steps: list[POCImplementationStep] = Field(default_factory=list)
    alignment: list[POCAlignment] = Field(default_factory=list)

    demo_scenario: str
    acceptance_criteria: list[str] = Field(default_factory=list)
    out_of_scope: list[str] = Field(default_factory=list)

    complexity: POCComplexity


class POCProposal(POCProposalData):
    job_id: UUID
    search_query: str
    job_relevance_score: float = Field(ge=0.0, le=100.0)
    generated_by: str


class POCGenerationRequest(BaseModel):
    criteria: SearchCriteria
    max_complexity: POCComplexity = POCComplexity.SMALL

class POCRequirementType(str, Enum):
    REQUIRED_SKILL = "required_skill"
    RESPONSIBILITY = "responsibility"
    PAIN_POINT = "pain_point"
    DELIVERABLE = "deliverable"
    BUSINESS_PROBLEM = "business_problem"


class POCCoverageStatus(str, Enum):
    COVERED = "covered"
    PARTIAL = "partial"
    MISSING = "missing"


class POCRequirement(BaseModel):
    id: str
    requirement_type: POCRequirementType
    text: str


class POCRequirementEvaluation(BaseModel):
    requirement_id: str
    status: POCCoverageStatus
    project_evidence: list[str] = Field(default_factory=list)
    explanation: str


class POCEvaluationData(BaseModel):
    requirement_evaluations: list[POCRequirementEvaluation] = Field(default_factory=list)
    strengths: list[str] = Field(default_factory=list)
    gaps: list[str] = Field(default_factory=list)
    unnecessary_complexity: list[str] = Field(default_factory=list)
    summary: str


class POCCoverageComponent(BaseModel):
    requirement_type: POCRequirementType
    score: float = Field(ge=0.0, le=100.0)
    weight: float = Field(gt=0.0, le=1.0)
    covered: int = Field(ge=0)
    partial: int = Field(ge=0)
    missing: int = Field(ge=0)


class POCEvaluation(BaseModel):
    job_id: UUID
    project_name: str
    evaluated_by: str

    requirement_coverage_score: float = Field(ge=0.0, le=100.0)
    explicit_skill_coverage_score: float | None = Field(default=None, ge=0.0, le=100.0)
    poc_relevance_score: float = Field(ge=0.0, le=100.0)

    coverage_components: list[POCCoverageComponent] = Field(default_factory=list)

    matched_required_skills: list[str] = Field(default_factory=list)
    missing_required_skills: list[str] = Field(default_factory=list)

    requirement_evaluations: list[POCRequirementEvaluation] = Field(default_factory=list)

    strengths: list[str] = Field(default_factory=list)
    gaps: list[str] = Field(default_factory=list)
    unnecessary_complexity: list[str] = Field(default_factory=list)

    summary: str
