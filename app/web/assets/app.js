"use strict";

const MIN_LENGTH = 20;
const MAX_LENGTH = 20_000;
const DEFAULT_TITLE = "Pasted job description";
const UUID = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i;
const byId = (id) => document.getElementById(id);
const form = byId("job-form");
const description = byId("job-description");
const titleField = byId("job-title");
const submit = byId("validate-button");
const startAnother = byId("new-job");
const jobMessage = byId("job-message");
const apiMessage = byId("api-message");
const checkButton = byId("check-api");
const panel = byId("analysis-panel");
const analysisBody = byId("analysis-body");
let busy = false;
let jobId = null;
let complete = false;
let saveUncertain = false;
let pocBusy = false;
let loadingSavedJob = false;
let openedFromSaved = false;
let onWorkspaceChange = () => {};

function setStatus(element, message, state = "") {
  element.textContent = message;
  element.dataset.state = state;
}

function textLength(text) {
  return Array.from(text).length;
}

function describeInput() {
  const length = textLength(description.value.trim());
  byId("job-count").textContent = `${length.toLocaleString("en-US")} characters`;
  return length;
}

function isTitleLength(value) {
  const length = textLength(value);
  return length >= 2 && length <= 200;
}

function pickTitle(text) {
  const firstLine = text.split(/\r?\n/, 1)[0].trim();
  const explicit = /^(?:job\s+title|title)\s*:\s*(.+)$/i.exec(firstLine)?.[1]?.trim();
  return explicit && isTitleLength(explicit) ? explicit : DEFAULT_TITLE;
}

function fieldError(field, message) {
  field.setAttribute("aria-invalid", "true");
  setStatus(jobMessage, message, "error");
  field.focus();
}

function syncControls() {
  const locked = busy || Boolean(jobId) || saveUncertain;
  description.readOnly = locked;
  titleField.readOnly = locked;
  submit.disabled = busy || complete || saveUncertain;
  submit.textContent = loadingSavedJob ? "Opening saved job…" : busy
    ? (jobId ? "Analyzing…" : "Saving…")
    : (complete ? "Analysis complete" : jobId
      ? (openedFromSaved ? "Analyze saved job" : "Retry analysis") : "Analyze job");
  startAnother.hidden = !jobId && !saveUncertain;
  startAnother.disabled = busy || pocBusy;
  byId("saved-job").hidden = !jobId;
  byId("saved-job-id").textContent = jobId ?? "";
  onWorkspaceChange();
}

class HttpError extends Error {
  constructor(status) {
    super(`HTTP ${status}`);
    this.status = status;
  }
}

async function requestJson(path, init = {}) {
  const response = await fetch(path, {
    ...init,
    cache: "no-store",
    headers: { Accept: "application/json", ...init.headers },
  });
  if (!response.ok) throw new HttpError(response.status);
  return response.json();
}

function appendText(parent, tag, text) {
  const element = document.createElement(tag);
  element.textContent = text;
  parent.append(element);
  return element;
}

function lines(value) {
  return Array.isArray(value) ? value.filter((line) => typeof line === "string" && line.trim()) : [];
}

function addList(parent, heading, value) {
  appendText(parent, "h3", heading);
  const items = lines(value);
  if (!items.length) {
    appendText(parent, "p", "None returned.");
    return;
  }
  const list = appendText(parent, "ul", "");
  for (const item of items) appendText(list, "li", item);
}

function renderAnalysis(analysis) {
  if (!analysis || analysis.job_id !== jobId || typeof analysis.role_summary !== "string") {
    throw new Error("Unexpected analysis response");
  }
  analysisBody.replaceChildren();
  appendText(analysisBody, "p", analysis.role_summary);
  if (typeof analysis.role_category === "string") {
    appendText(analysisBody, "p", `Role category: ${analysis.role_category}`);
  }
  addList(analysisBody, "Required skills", analysis.required_skills);
  addList(analysisBody, "Preferred skills", analysis.preferred_skills);
  addList(analysisBody, "Responsibilities", analysis.responsibilities);
  appendText(analysisBody, "h3", "Supporting excerpts");
  const evidence = Array.isArray(analysis.evidence) ? analysis.evidence.filter((row) =>
    typeof row?.claim === "string" && typeof row.source_text === "string"
  ) : [];
  if (evidence.length === 0) {
    appendText(analysisBody, "p", "No supporting excerpts returned.");
  } else {
    const list = appendText(analysisBody, "ol", "");
    for (const row of evidence) {
      const entry = appendText(list, "li", row.claim);
      appendText(entry, "blockquote", row.source_text);
    }
  }
  panel.hidden = false;
  byId("analysis-title").focus();
}

async function getOrAnalyze(id, retry) {
  const base = `/jobs/${encodeURIComponent(id)}`;
  if (retry) {
    try {
      return await requestJson(`${base}/analysis`);
    } catch (error) {
      if (!(error instanceof HttpError) || error.status !== 404) throw error;
    }
  }
  return requestJson(`${base}/analyze`, { method: "POST" });
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (busy || complete || saveUncertain) return;
  const retry = Boolean(jobId);
  const text = description.value.trim();
  const title = titleField.value.trim();
  if (!retry) {
    const size = describeInput();
    if (size < MIN_LENGTH || size > MAX_LENGTH) {
      fieldError(description, "Enter between 20 and 20,000 characters after trimming spaces.");
      return;
    }
    if (title && !isTitleLength(title)) {
      fieldError(titleField, "Enter a title of 2–200 characters, or leave it blank.");
      return;
    }
  }

  busy = true;
  syncControls();
  try {
    if (!retry) {
      setStatus(jobMessage, "Saving the job…");
      const saved = await requestJson("/jobs/manual", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: title || pickTitle(text), job_overview: text }),
      });
      if (typeof saved?.id !== "string" || !UUID.test(saved.id)) {
        throw new Error("Save response did not include a valid job ID");
      }
      jobId = saved.id;
      if (typeof saved.title === "string") titleField.value = saved.title;
      syncControls();
    }

    setStatus(jobMessage, retry ? "Checking for saved analysis before retrying…" : "Job saved. Analyzing with Ollama…");
    renderAnalysis(await getOrAnalyze(jobId, retry));
    complete = true;
    setStatus(jobMessage, "Job and analysis saved.", "success");
    openPoc(jobId, titleField.value);
  } catch (error) {
    const suffix = error instanceof HttpError ? ` (HTTP ${error.status})` : "";
    if (jobId) {
      setStatus(jobMessage, `Job saved, but analysis did not load${suffix}. Check FastAPI and Ollama, then retry this job.`, "error");
    } else if (error instanceof HttpError && error.status === 422) {
      setStatus(jobMessage, "FastAPI rejected the job fields (HTTP 422). Check the title and description, then try again.", "error");
    } else {
      saveUncertain = true;
      setStatus(jobMessage, `Could not confirm the save${suffix}. Refresh Saved jobs to check for this posting before submitting it again.`, "error");
    }
  } finally {
    busy = false;
    syncPoc();
    if (complete && openedFromSaved) void loadSavedPoc();
  }
});

for (const field of [description, titleField]) {
  field.addEventListener("input", () => {
    describeInput();
    field.removeAttribute("aria-invalid");
    setStatus(jobMessage, "");
  });
}

startAnother.addEventListener("click", () => {
  if (busy || pocBusy || (!jobId && !saveUncertain)) return;
  resetPoc();
  jobId = null;
  openedFromSaved = false;
  complete = false;
  saveUncertain = false;
  form.reset();
  panel.hidden = true;
  analysisBody.replaceChildren();
  describeInput();
  setStatus(jobMessage, "");
  syncControls();
  description.focus();
});

async function checkApi() {
  checkButton.disabled = true;
  setStatus(apiMessage, "Checking FastAPI…");
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4000);
  try {
    const result = await requestJson("/health", { signal: controller.signal });
    if (result?.status !== "ok") {
      setStatus(apiMessage, "FastAPI responded, but did not report a healthy status.", "error");
      return;
    }
    setStatus(apiMessage, "FastAPI connected. Ollama was not checked.", "success");
  } catch (error) {
    const message = controller.signal.aborted
      ? "The FastAPI health check timed out."
      : error instanceof HttpError
        ? `Health check failed (HTTP ${error.status}).`
        : "Could not read the FastAPI health response.";
    setStatus(apiMessage, message, "error");
  } finally {
    clearTimeout(timer);
    checkButton.disabled = false;
  }
}

describeInput();
syncControls();
checkButton.addEventListener("click", checkApi);
void checkApi();
