from datetime import datetime, timezone
from uuid import UUID

from app.llm.resume_matcher import ResumeMatcher
from app.models.resume import ResumeAssessment, ResumeCriterion, ResumeCriterionKind, ResumeMatch, ResumeRecommendation, ResumeSummary
from app.models.schemas import Job, JobAnalysis
from app.repositories.resume_repository import resume_repository
from app.scoring.hybrid_relevance import normalize_skill, weighted_score
from app.services.resume_extraction import ResumeFileError, extract_resume_text

MAX_CRITERIA = 40
POINTS = {"matched": 100.0, "partial": 50.0, "not_evidenced": 0.0}
PRIORITY = {"required_skill": 0, "experience": 1, "preferred_skill": 2}


class ResumeCriteriaError(ValueError):
    pass


def comparison_criteria(job: Job, analysis: JobAnalysis) -> list[ResumeCriterion]:
    groups: tuple[tuple[ResumeCriterionKind, list[str]], ...] = (
        ("required_skill", analysis.required_skills),
        ("preferred_skill", analysis.preferred_skills),
        ("experience", analysis.responsibilities + analysis.expected_deliverables),
    )
    if " ".join(job.job_overview.split()).casefold() == " ".join(job.title.split()).casefold():
        groups = (("experience", [job.title]),)

    criteria = []
    seen_skills: set[str] = set()
    seen_experience: set[str] = set()
    for kind, items in groups:
        seen = seen_experience if kind == "experience" else seen_skills
        for item in items:
            item = " ".join(item.split())
            if not item:
                continue
            key = item.casefold() if kind == "experience" else normalize_skill(item) or item.casefold()
            if key not in seen:
                seen.add(key)
                criteria.append(ResumeCriterion(id=f"R{len(criteria) + 1}", kind=kind, requirement=item))
    if not criteria:
        if job.title.strip().casefold() == "pasted job description":
            raise ResumeCriteriaError("This job analysis has no skills or experience to compare. Analyze a fuller posting and try again.")
        criteria.append(ResumeCriterion(id="R1", kind="experience", requirement=job.title))
    if len(criteria) > MAX_CRITERIA:
        raise ResumeCriteriaError(f"Compare up to {MAX_CRITERIA} requirements at a time. Try a more focused job posting.")
    return criteria


def category_score(assessments: list[ResumeAssessment], kind: ResumeCriterionKind) -> float | None:
    points = [POINTS[row.status] for row in assessments if row.kind == kind]
    return sum(points) / len(points) if points else None


def recommendations(assessments: list[ResumeAssessment]) -> list[ResumeRecommendation]:
    ordered = sorted(assessments, key=lambda row: (row.status == "matched", PRIORITY[row.kind], POINTS[row.status]))
    output = []
    suggested_strengths: set[str] = set()
    for row in ordered:
        if row.status == "matched":
            category = "experience" if row.kind == "experience" else "skill"
            if category in suggested_strengths:
                continue
            suggested_strengths.add(category)
            guidance = (
                "Lead with what you did and add the scope or a verifiable outcome if you have one."
                if category == "experience" else
                "Tie this skill to a specific role or project and name the deliverable it helped you complete."
            )
        elif row.status == "partial":
            guidance = "Clarify how your related work meets the remaining part of the requirement. Add a specific example if you can support it."
        elif row.kind == "experience":
            guidance = "If you have done this work, add a project or role that shows your contribution and its outcome."
        else:
            guidance = "If you have this skill, name it and show where you used it in a project or role."
        output.append(ResumeRecommendation(criterion_id=row.id, guidance=guidance))
        if len(output) == 5:
            break
    return output


class ResumeService:
    def __init__(self, matcher: ResumeMatcher | None = None):
        self.matcher = matcher if matcher is not None else ResumeMatcher()

    def import_file(self, filename: str, content: bytes) -> ResumeSummary:
        filename = filename.strip()
        if not filename or any(not char.isprintable() or char in "/\\" for char in filename):
            raise ResumeFileError("Use a valid file name without path separators.")
        return resume_repository.add(filename, content, extract_resume_text(filename, content))

    def match(self, job: Job, analysis: JobAnalysis, resume_id: UUID) -> ResumeMatch:
        criteria = comparison_criteria(job, analysis)
        assessments = self.matcher.assess(resume_repository.text(resume_id), criteria)
        skill_components = [
            (score, weight) for score, weight in (
                (category_score(assessments, "required_skill"), 0.8),
                (category_score(assessments, "preferred_skill"), 0.2),
            ) if score is not None
        ]
        skill_score = weighted_score(skill_components) if skill_components else None
        experience_score = category_score(assessments, "experience")
        overall = weighted_score([(score, weight) for score, weight in ((skill_score, 0.6), (experience_score, 0.4)) if score is not None])
        return resume_repository.save_match(ResumeMatch(
            resume_id=resume_id, job_id=job.id, evaluated_at=datetime.now(timezone.utc), model=self.matcher.client.model,
            overall_score=overall, skill_score=skill_score,
            experience_score=round(experience_score, 2) if experience_score is not None else None,
            assessments=assessments, recommendations=recommendations(assessments),
        ))


resume_service = ResumeService()
