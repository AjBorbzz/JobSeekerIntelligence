"use strict";

const savedFilter = byId("saved-filter");
const savedSelect = byId("saved-select");
const openSaved = byId("open-saved");
const refreshSaved = byId("refresh-saved");
const savedMessage = byId("saved-message");
let savedJobs = [];
let refreshingJobs = false;

function syncSavedControls() {
  const blocked = busy || pocBusy || refreshingJobs;
  savedFilter.disabled = blocked || !savedJobs.length;
  savedSelect.disabled = blocked || savedSelect.options.length < 2;
  openSaved.disabled = savedSelect.disabled || !savedSelect.value;
  refreshSaved.disabled = blocked;
}

function paintSavedList() {
  const selected = savedSelect.value;
  const query = savedFilter.value.trim().toLowerCase();
  const matching = savedJobs.filter((job) =>
    `${job.title} ${job.company ?? ""}`.toLowerCase().includes(query)
  );
  savedSelect.replaceChildren();
  appendText(savedSelect, "option", "Choose a saved job").value = "";
  for (const job of matching) {
    const company = job.company ? ` · ${job.company}` : "";
    appendText(savedSelect, "option", `${job.title}${company} · ${job.id.slice(0, 8)}`).value = job.id;
  }
  savedSelect.value = matching.some((job) => job.id === selected) ? selected : "";
  const message = !savedJobs.length ? "No saved jobs yet."
    : !matching.length ? "No saved jobs match this filter."
    : `${matching.length} of ${savedJobs.length} saved jobs shown.`;
  setStatus(savedMessage, message);
  syncSavedControls();
}

async function fetchSavedJobs() {
  if (refreshSaved.disabled) return;
  refreshingJobs = true;
  syncSavedControls();
  setStatus(savedMessage, "Loading saved jobs…");
  try {
    const jobs = await requestJson("/jobs");
    if (!Array.isArray(jobs) || !jobs.every((job) =>
      typeof job?.id === "string" && UUID.test(job.id) && typeof job.title === "string" &&
      (job.company == null || typeof job.company === "string")
    )) {
      throw new Error("Unexpected saved job list");
    }
    savedJobs = jobs;
    paintSavedList();
  } catch (error) {
    savedJobs = [];
    paintSavedList();
    const suffix = error instanceof HttpError ? ` (HTTP ${error.status})` : "";
    setStatus(savedMessage, `Could not load the saved jobs${suffix}. Check FastAPI and refresh the list.`, "error");
  } finally {
    refreshingJobs = false;
    syncSavedControls();
  }
}

async function openSelectedJob() {
  if (openSaved.disabled || busy || pocBusy) return;
  const id = savedSelect.value;
  if (!savedJobs.some((job) => job.id === id)) return;
  if (!jobId && !saveUncertain && (description.value.trim() || titleField.value.trim()) &&
      !window.confirm("Replace the unsaved draft with this saved job?")) return;

  let loadPoc = false;
  busy = true;
  loadingSavedJob = true;
  syncPoc();
  setStatus(savedMessage, "Opening saved job…");
  try {
    const base = `/jobs/${encodeURIComponent(id)}`;
    const saved = await requestJson(base);
    if (saved?.id !== id || typeof saved.title !== "string" || typeof saved.job_overview !== "string") {
      throw new Error("Unexpected saved job response");
    }
    const analysis = await readOptional(`${base}/analysis`);
    if (analysis !== null && (analysis.job_id !== id || typeof analysis.role_summary !== "string")) {
      throw new Error("Unexpected saved analysis response");
    }

    resetPoc();
    jobId = id;
    openedFromSaved = true;
    complete = analysis !== null;
    saveUncertain = false;
    titleField.value = saved.title;
    description.value = saved.job_overview;
    titleField.removeAttribute("aria-invalid");
    description.removeAttribute("aria-invalid");
    describeInput();
    panel.hidden = true;
    analysisBody.replaceChildren();
    if (analysis !== null) {
      renderAnalysis(analysis);
      openPoc(id, saved.title);
      loadPoc = true;
      setStatus(jobMessage, "Saved job and analysis opened.", "success");
    } else {
      setStatus(jobMessage, "Job opened. No analysis is saved. Analyze saved job to continue.");
    }
    setStatus(savedMessage, `Opened ${saved.title}.`, "success");
  } catch (error) {
    const suffix = error instanceof HttpError ? ` (HTTP ${error.status})` : "";
    setStatus(savedMessage, `Could not open that saved job${suffix}. The current view was kept.`, "error");
  } finally {
    loadingSavedJob = false;
    busy = false;
    syncPoc();
  }
  if (loadPoc) await loadSavedPoc();
}

onWorkspaceChange = syncSavedControls;
savedFilter.addEventListener("input", paintSavedList);
savedSelect.addEventListener("change", syncSavedControls);
refreshSaved.addEventListener("click", fetchSavedJobs);
openSaved.addEventListener("click", openSelectedJob);
syncSavedControls();
void fetchSavedJobs();