import json
from dataclasses import replace
from datetime import datetime, timezone
from uuid import uuid4

import pytest
from sqlalchemy.orm import sessionmaker

from app.db.database import Base, create_sqlite_engine
from app.evaluation import revise_poc as module
from app.models.poc_evaluation_snapshot import POCEvaluationSnapshot
from app.models.poc_snapshot import POCProposalSnapshot
from app.models.schemas import (
    Job, JobAnalysis, POCEvaluation, POCFeature, POCGenerationRequest, POCProposal,
    POCRequirement, POCRequirementEvaluation, SearchCriteria,
)
from app.repositories.job_repository import JobRepository
from app.repositories.poc_evaluation_repository import POCEvaluationRepository
from app.repositories.poc_proposal_repository import POCProposalRepository

NOW = datetime(2026, 1, 1, tzinfo=timezone.utc)


def requirements(analysis):
    return [
        POCRequirement(id=f"required_skill:{index}", requirement_type="required_skill", text=skill)
        for index, skill in enumerate(analysis.required_skills, 1)
    ]


def evaluation(analysis, proposal, values, score, model="test-evaluator"):
    return POCEvaluation(
        job_id=analysis.job_id, project_name=proposal.project_name, evaluated_by=model,
        requirement_coverage_score=score, poc_relevance_score=score, summary="Test assessment",
        requirement_evaluations=[
            POCRequirementEvaluation(
                requirement_id=row.id, status=status, explanation="Test status",
                project_evidence=[] if status == "missing" else [proposal.features[0].description],
            )
            for row, status in zip(requirements(analysis), values, strict=True)
        ],
    )


def validate(rows, proposal, assessment):
    # Small stand-in for the existing evaluator validator; no Ollama is needed.
    sources = [row.description for row in proposal.features]
    for row in assessment.requirement_evaluations:
        if row.status.value != "missing" and not all(quote in sources for quote in row.project_evidence):
            raise ValueError("invalid evidence")


@pytest.fixture
def inputs():
    job_id = uuid4()
    analysis = JobAnalysis(
        job_id=job_id, role_category="backend", role_summary="Work with Python and SQL",
        required_skills=["Python", "SQL"],
    )
    proposal = POCProposal(
        job_id=job_id, project_name="Local CSV summary", objective="Summarize a synthetic CSV",
        problem_statement="Manual counts are slow", why_relevant="Shows data processing",
        tech_stack=["Python", "SQLite"], features=[
            POCFeature(name="Summarize", description="Python counts rows", job_relevance="Data processing"),
            POCFeature(name="Export", description="Writes a local summary", job_relevance="Reporting"),
        ],
        demo_scenario="Show a row count", acceptance_criteria=["Count is reproducible"],
        out_of_scope=["No external services"], complexity="small", search_query="Python SQL",
        job_relevance_score=77, generated_by="test-generator",
    )
    request = POCGenerationRequest(criteria=SearchCriteria(query="Python SQL"))
    saved = evaluation(analysis, proposal, ("covered", "missing"), 40, model="older-evaluator")
    source = POCProposalSnapshot(
        id=12, job_id=job_id, request=request.model_dump(mode="json"), analysis=analysis.model_dump(mode="json"),
        proposal=proposal.model_dump(mode="json"), saved_at=NOW, schema_version=1,
    )
    snapshot = POCEvaluationSnapshot(
        id=20, proposal_id=12, evaluation=saved.model_dump(mode="json"), saved_at=NOW, schema_version=1,
    )
    return source, snapshot


@pytest.fixture
def runner():
    calls = []

    def evaluate(analysis, proposal):
        calls.append("evaluate")
        assert analysis.required_skills == ["Python", "SQL"]
        if proposal.generated_by == "test-reviser":
            return evaluation(analysis, proposal, ("covered", "partial"), 85)
        return evaluation(analysis, proposal, ("covered", "missing"), 75)

    def edit(payload):
        calls.append("edit")
        assert json.loads(payload)["target"]["text"] == "SQL"
        assert "job_relevance_score" not in json.loads(payload)
        return module.RevisionReply(edit=module.FeatureEdit(
            feature_index=0, description="Python queries row counts with SQLite",
            demo_scenario="Show a local SQL row-count query",
            acceptance_criterion="SQL count matches the fixture",
        ))

    return module.RevisionComponents("test-reviser", requirements, validate, evaluate, edit), calls


def test_compares_fresh_pair_and_preserves_locked_fields(inputs, runner):
    components, calls = runner
    source, saved = inputs
    original = source.model_dump_json()
    report = module.revise(source, saved, components)
    assert calls == ["evaluate", "edit", "evaluate"]
    assert report["status"] == "review_candidate"
    assert report["comparison"]["before_poc_score"] == 75
    assert report["comparison"]["poc_score_delta"] == 10
    assert report["target"]["id"] == "required_skill:2"
    candidate = report["candidate"]
    for key in ("job_id", "project_name", "tech_stack", "architecture", "complexity", "out_of_scope",
                "search_query", "job_relevance_score", "implementation_steps"):
        assert candidate[key] == source.proposal[key]
    assert candidate["features"][1] == source.proposal["features"][1]
    assert candidate["acceptance_criteria"][:-1] == source.proposal["acceptance_criteria"]
    assert source.model_dump_json() == original


@pytest.mark.parametrize("values,score", [
    (("covered", "missing"), 90),  # Target did not improve.
    (("partial", "covered"), 90),  # Another requirement regressed.
    (("covered", "partial"), 74),  # Aggregate fell.
])
def test_keeps_original_on_quality_regression(inputs, runner, values, score):
    components, calls = runner

    def evaluate(analysis, proposal):
        if proposal.generated_by == "test-reviser":
            calls.append("evaluate")
            return evaluation(analysis, proposal, values, score)
        return components.evaluate(analysis, proposal)

    result = module.revise(*inputs, replace(components, evaluate=evaluate))
    assert result["status"] == "keep_original"
    assert calls == ["evaluate", "edit", "evaluate"]
    assert result["candidate"] is not None


def test_different_evaluator_identifier_refuses_comparison(inputs, runner):
    components, _ = runner

    def evaluate(analysis, proposal):
        if proposal.generated_by == "test-reviser":
            return evaluation(analysis, proposal, ("covered", "partial"), 85, model="changed")
        return components.evaluate(analysis, proposal)

    report = module.revise(*inputs, replace(components, evaluate=evaluate))
    assert report["error"]["stage"] == "comparison"
    assert report["status"] == "error"


def test_wrong_saved_version_rejected_before_model_calls(inputs, runner):
    source, saved = inputs
    components, calls = runner
    with pytest.raises(ValueError, match="different proposal version"):
        module.revise(source, saved.model_copy(update={"proposal_id": 99}), components)
    assert not calls


def test_fully_covered_saved_evaluation_skips_inference(inputs, runner):
    source, saved = inputs
    components, calls = runner
    analysis = JobAnalysis.model_validate(source.analysis)
    proposal = POCProposal.model_validate(source.proposal)
    all_covered = evaluation(analysis, proposal, ("covered", "covered"), 100)
    saved = saved.model_copy(update={"evaluation": all_covered.model_dump(mode="json")})
    assert module.revise(source, saved, components)["status"] == "no_saved_gap"
    assert not calls


def test_stale_gap_stops_after_one_original_evaluation(inputs, runner):
    components, calls = runner

    def evaluate(analysis, proposal):
        calls.append("evaluate")
        return evaluation(analysis, proposal, ("covered", "covered"), 100)

    result = module.revise(*inputs, replace(components, evaluate=evaluate))
    assert result["status"] == "saved_gap_not_confirmed"
    assert calls == ["evaluate"]


def test_model_can_decline_without_candidate_evaluation(inputs, runner):
    components, calls = runner
    result = module.revise(*inputs, replace(components, propose_edit=lambda payload: {"edit": None}))
    assert result["status"] == "declined"
    assert calls == ["evaluate"]


def test_unchanged_patch_skips_candidate_evaluation(inputs, runner):
    source, _ = inputs
    components, calls = runner
    reply = {"edit": {
        "feature_index": 0, "description": source.proposal["features"][0]["description"],
        "demo_scenario": source.proposal["demo_scenario"], "acceptance_criterion": " count is reproducible ",
    }}
    result = module.revise(*inputs, replace(components, propose_edit=lambda payload: reply))
    assert result["status"] == "unchanged"
    assert calls == ["evaluate"]


@pytest.mark.parametrize("key,value", [("feature_index", 99), ("tech_stack", ["unsupported"])])
def test_invalid_edit_is_not_evaluated(inputs, runner, key, value):
    components, calls = runner

    def edit(payload):
        reply = components.propose_edit(payload).model_dump()
        reply["edit"][key] = value
        return reply

    result = module.revise(*inputs, replace(components, propose_edit=edit))
    assert result["status"] == "error"
    assert result["error"]["stage"] == "revision"
    assert calls == ["evaluate", "edit"]


def test_candidate_error_records_stage_without_raw_exception(inputs, runner):
    components, _ = runner

    def evaluate(analysis, proposal):
        if proposal.generated_by == "test-reviser":
            raise RuntimeError("raw output must not be copied")
        return components.evaluate(analysis, proposal)

    result = module.revise(*inputs, replace(components, evaluate=evaluate))
    assert result["error"] == {"stage": "candidate_evaluation", "type": "RuntimeError"}
    assert result["candidate"] is not None
    assert "raw output must not be copied" not in json.dumps(result)


def test_loads_pinned_sqlite_version_and_does_not_write_back(tmp_path, inputs, runner):
    source, saved = inputs
    engine = create_sqlite_engine(tmp_path / "test.db")
    Base.metadata.create_all(engine)
    factory = sessionmaker(bind=engine, expire_on_commit=False)
    try:
        JobRepository(factory).add(Job(
            id=source.job_id, created_at=NOW, title="Backend Developer",
            job_overview="Write Python reports and SQL summaries.",
        ))
        proposals, evaluations = POCProposalRepository(factory), POCEvaluationRepository(factory)
        analysis = JobAnalysis.model_validate(source.analysis)
        proposal = POCProposal.model_validate(source.proposal)
        request = POCGenerationRequest.model_validate(source.request)
        first = proposals.add(source.job_id, request, analysis, proposal)
        newer = proposals.add(source.job_id, request, analysis, proposal)
        evaluated = evaluations.add(source.job_id, first.id, analysis, POCEvaluation.model_validate(saved.evaluation))
        loaded = module.load_pair(proposals, evaluations, source.job_id, first.id)
        assert loaded[0] == first and loaded[1] == evaluated
        with pytest.raises(ValueError, match="no saved evaluation"):
            module.load_pair(proposals, evaluations, source.job_id, newer.id)
        with pytest.raises(ValueError, match="not found"):
            module.load_pair(proposals, evaluations, uuid4(), first.id)
        assert module.revise(*loaded, runner[0])["status"] == "review_candidate"
        assert proposals.get_latest(source.job_id) == newer
        assert evaluations.get_latest(source.job_id, first.id) == evaluated
        assert evaluations.get_latest(source.job_id, newer.id) is None
    finally:
        engine.dispose()


def test_report_preserves_previous_file(tmp_path, inputs, runner):
    path = tmp_path / "revision.json"
    report = module.revise(*inputs, runner[0])
    module.save_report(path, report)
    with pytest.raises(FileExistsError):
        module.save_report(path, {"status": "overwrite"})
    assert json.loads(path.read_text(encoding="utf-8")) == report

def test_no_editable_feature_skips_inference(inputs, runner):
    source, saved = inputs
    components, calls = runner
    source = source.model_copy(update={"proposal": {**source.proposal, "features": []}})
    analysis = JobAnalysis.model_validate(source.analysis)
    proposal = POCProposal.model_validate(source.proposal)
    assessment = evaluation(analysis, proposal, ("missing", "missing"), 0)
    saved = saved.model_copy(update={"evaluation": assessment.model_dump(mode="json")})
    assert module.revise(source, saved, components)["status"] == "no_editable_feature"
    assert not calls


def test_input_budget_stops_before_reviser(inputs, runner, monkeypatch):
    components, calls = runner
    monkeypatch.setattr(module, "MAX_REVISION_INPUT", 1)
    result = module.revise(*inputs, components)
    assert result["error"] == {"stage": "revision", "type": "ValueError"}
    assert calls == ["evaluate"]


def test_saved_requirement_ids_must_match_pinned_analysis(inputs, runner):
    source, saved = inputs
    components, calls = runner
    changed = POCEvaluation.model_validate(saved.evaluation)
    changed.requirement_evaluations[0].requirement_id = "not-in-saved-analysis"
    invalid = saved.model_copy(update={"evaluation": changed.model_dump(mode="json")})
    with pytest.raises(ValueError, match="requirement IDs"):
        module.revise(source, invalid, components)
    assert not calls