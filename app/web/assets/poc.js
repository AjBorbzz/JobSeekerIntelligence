"use strict";

const pocPanel = byId("poc-panel");
const pocForm = byId("poc-form");
const pocQuery = byId("poc-query");
const pocComplexity = byId("poc-complexity");
const pocGenerate = byId("generate-poc");
const pocEvaluate = byId("evaluate-poc");
const pocCheck = byId("check-poc");
const pocMessage = byId("poc-message");
const pocResult = byId("poc-result");
const evaluationResult = byId("evaluation-result");
const pdfAction = byId("pdf-action");
const pdfLink = byId("poc-pdf");
let pocJobId = null;
let currentProposal = null;
let currentEvaluation = null;
let needsReadback = false;

function pocBase() {
  return `/jobs/${encodeURIComponent(pocJobId)}`;
}

function syncPoc() {
  const blocked = !pocJobId || busy || pocBusy || needsReadback;
  pocGenerate.disabled = blocked || Boolean(currentProposal);
  pocEvaluate.disabled = blocked || !currentProposal || Boolean(currentEvaluation);
  pocCheck.disabled = !pocJobId || busy || pocBusy;
  pocQuery.readOnly = pocGenerate.disabled;
  pocComplexity.disabled = pocGenerate.disabled;
  const canDownload = Boolean(pocJobId && currentEvaluation && !needsReadback && !busy && !pocBusy);
  pdfAction.hidden = !canDownload;
  if (canDownload) pdfLink.href = `${pocBase()}/report.pdf`;
  else pdfLink.removeAttribute("href");
  syncControls();
}

function resetPoc() {
  pocJobId = null;
  currentProposal = null;
  currentEvaluation = null;
  needsReadback = false;
  pocPanel.hidden = true;
  pocForm.reset();
  pocQuery.removeAttribute("aria-invalid");
  setStatus(pocMessage, "");
  renderPoc();
  syncPoc();
}

function openPoc(id, title) {
  resetPoc();
  pocJobId = id;
  pocQuery.value = title === DEFAULT_TITLE ? "" : title;
  pocPanel.hidden = false;
  syncPoc();
}

function scoreLabel(value) {
  return typeof value === "number" && Number.isFinite(value) ? `${value.toFixed(1)}/100` : "Not available";
}

function renderPoc() {
  pocResult.replaceChildren();
  evaluationResult.replaceChildren();
  pocResult.hidden = !currentProposal;
  evaluationResult.hidden = !currentEvaluation;
  if (!currentProposal) return;

  const proposal = currentProposal;
  appendText(pocResult, "h3", proposal.project_name);
  appendText(pocResult, "p", proposal.objective);
  appendText(pocResult, "p", `Complexity: ${proposal.complexity} · Job relevance: ${scoreLabel(proposal.job_relevance_score)}`);
  addList(pocResult, "Technology stack", proposal.tech_stack);
  const features = Array.isArray(proposal.features) ? proposal.features : [];
  addList(pocResult, "Proposed features", features.filter((item) =>
    typeof item?.name === "string" && typeof item.description === "string"
  ).map((item) => `${item.name} — ${item.description}`));
  addList(pocResult, "Acceptance criteria", proposal.acceptance_criteria);
  if (!currentEvaluation) return;

  const evaluation = currentEvaluation;
  appendText(evaluationResult, "h3", "POC evaluation");
  appendText(evaluationResult, "p", evaluation.summary);
  appendText(evaluationResult, "p", `POC relevance: ${scoreLabel(evaluation.poc_relevance_score)} · Requirement coverage: ${scoreLabel(evaluation.requirement_coverage_score)}`);
  addList(evaluationResult, "Strengths", evaluation.strengths);
  addList(evaluationResult, "Gaps", evaluation.gaps);
  appendText(evaluationResult, "h3", "Requirement evidence");
  const list = appendText(evaluationResult, "ol", "");
  for (const row of evaluation.requirement_evaluations) {
    const entry = appendText(list, "li", "");
    appendText(entry, "strong", `${row.requirement_id} — ${row.status}`);
    appendText(entry, "p", row.explanation);
    for (const quote of lines(row.project_evidence)) appendText(entry, "blockquote", quote);
  }
}

function checkedProposal(value) {
  if (!value || value.job_id !== pocJobId || typeof value.project_name !== "string" ||
      !value.project_name.trim() || typeof value.objective !== "string" || typeof value.complexity !== "string") {
    throw new Error("Unexpected proposal response");
  }
  return value;
}

function checkedEvaluation(value, proposal) {
  if (!value || value.job_id !== pocJobId || value.project_name !== proposal.project_name ||
      typeof value.summary !== "string" || !Array.isArray(value.requirement_evaluations) ||
      !value.requirement_evaluations.every((row) => typeof row?.requirement_id === "string" &&
        ["covered", "partial", "missing"].includes(row.status) && typeof row.explanation === "string")) {
    throw new Error("Unexpected evaluation response");
  }
  return value;
}

async function readOptional(path) {
  try {
    return await requestJson(path);
  } catch (error) {
    if (error instanceof HttpError && error.status === 404) return null;
    throw error;
  }
}

async function runPocAction(message, action) {
  if (!pocJobId || pocBusy || busy) return;
  pocBusy = true;
  syncPoc();
  setStatus(pocMessage, message);
  try {
    const result = await action();
    needsReadback = false;
    renderPoc();
    setStatus(pocMessage, result, "success");
  } catch (error) {
    needsReadback = true;
    currentEvaluation = null;
    renderPoc();
    const suffix = error instanceof HttpError ? ` (HTTP ${error.status})` : "";
    setStatus(pocMessage, `Could not confirm the result${suffix}. Check FastAPI logs, then check saved results before trying again.`, "error");
  } finally {
    pocBusy = false;
    syncPoc();
  }
}

pocQuery.addEventListener("input", () => pocQuery.removeAttribute("aria-invalid"));
pocForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (pocGenerate.disabled) return;
  const query = pocQuery.value.trim();
  if (textLength(query) < 2 || textLength(query) > 300) {
    pocQuery.setAttribute("aria-invalid", "true");
    setStatus(pocMessage, "Enter a search focus of 2–300 characters.", "error");
    pocQuery.focus();
    return;
  }
  pocQuery.removeAttribute("aria-invalid");
  await runPocAction("Generating and saving the proposal…", async () => {
    currentProposal = checkedProposal(await requestJson(`${pocBase()}/poc`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ criteria: { query }, max_complexity: pocComplexity.value }),
    }));
    return "Proposal saved. Evaluate it to check coverage.";
  });
});

pocEvaluate.addEventListener("click", async () => {
  if (pocEvaluate.disabled) return;
  await runPocAction("Evaluating the saved proposal…", async () => {
    currentEvaluation = checkedEvaluation(await requestJson(`${pocBase()}/poc/evaluate`, {
      method: "POST",
    }), currentProposal);
    return "Evaluation saved. The PDF uses the latest saved proposal and its linked evaluation.";
  });
});

async function loadSavedPoc() {
  await runPocAction("Checking saved results…", async () => {
    currentProposal = null;
    currentEvaluation = null;
    renderPoc();
    const saved = await readOptional(`${pocBase()}/poc`);
    if (saved === null) return "No saved proposal found. Generate one if any earlier request has finished.";
    currentProposal = checkedProposal(saved);
    const evaluation = await readOptional(`${pocBase()}/poc/evaluation`);
    if (evaluation === null) return "Proposal found. No evaluation is saved for the latest proposal.";
    currentEvaluation = checkedEvaluation(evaluation, currentProposal);
    return "Saved proposal and evaluation loaded. No inference was run.";
  });
}

pocCheck.addEventListener("click", async () => {
  if (!pocCheck.disabled) await loadSavedPoc();
});