import { useEffect, useRef, useState } from "react";
import { Download, FileText, FileUser, Lightbulb, ListChecks, RefreshCw, ScanText, Trash2, Upload } from "lucide-react";
import { deleteRecord, jobDate, jobPath, message, optional, request, uploadFile } from "@/lib/api";
import type { Analysis, Job, ResumeAssessment, ResumeMatch, ResumeSummary } from "@/lib/types";
import { Empty, Notice, PageHeading, PanelHeader, Spinner } from "./ui";

const FILE_LIMIT = 5 * 1024 * 1024;
const statuses = { matched: "Matched", partial: "Partial match", not_evidenced: "No evidence found" };
const kinds = { required_skill: "Required skill", preferred_skill: "Preferred skill", experience: "Experience" };
const savedAt = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "medium" });

export function ResumeWorkspace({ jobs, activeJob, onOpenJob, onNewJob, jobWorking }: {
  jobs: Job[]; activeJob: Job | null; onOpenJob: (job: Job) => void; onNewJob: () => void; jobWorking: boolean;
}) {
  const fileInput = useRef<HTMLInputElement>(null);
  const [library, setLibrary] = useState<ResumeSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [libraryRevision, setLibraryRevision] = useState(0);
  const [libraryError, setLibraryError] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [selectedId, setSelectedId] = useState("");
  const [chosenJobId, setChosenJobId] = useState<string | null>(null);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [action, setAction] = useState<"uploading" | "removing" | "matching" | null>(null);
  const [notice, setNotice] = useState("");
  const resume = library.find(({ id }) => id === selectedId) ?? library[0];
  const job = jobs.find(({ id }) => id === (chosenJobId ?? activeJob?.id));

  useEffect(() => {
    let ignore = false;
    setLoading(true);
    setLibraryError("");
    void request<ResumeSummary[]>("/resumes")
      .then((saved) => { if (!ignore) setLibrary(saved); })
      .catch((cause) => { if (!ignore) setLibraryError(message(cause)); })
      .finally(() => { if (!ignore) setLoading(false); });
    return () => { ignore = true; };
  }, [libraryRevision]);

  async function runAction(operation: "uploading" | "removing", callback: () => Promise<void>) {
    setAction(operation);
    setLibraryError("");
    setNotice("");
    try {
      await callback();
    } catch (cause) {
      setLibraryError(message(cause));
    } finally {
      setAction(null);
    }
  }

  async function upload() {
    if (!file || action || loading) return;
    if (file.size > FILE_LIMIT) {
      setLibraryError("Choose a résumé file of 5 MB or smaller.");
      return;
    }
    await runAction("uploading", async () => {
      const saved = await uploadFile<ResumeSummary>(`/resumes?filename=${encodeURIComponent(file.name)}`, file);
      setLibrary((previous) => previous.some(({ id }) => id === saved.id) ? previous : [saved, ...previous]);
      setSelectedId(saved.id);
      setConfirmRemove(false);
      setFile(null);
      if (fileInput.current) fileInput.current.value = "";
      setNotice(`${saved.filename} is saved.`);
    });
  }

  async function remove() {
    if (!resume || action) return;
    await runAction("removing", async () => {
      await deleteRecord(`/resumes/${resume.id}`);
      setLibrary((previous) => previous.filter(({ id }) => id !== resume.id));
      setSelectedId("");
      setConfirmRemove(false);
      setNotice("Résumé and its saved matches removed.");
    });
  }

  return <>
    <PageHeading title="Résumé match" description="Compare your skills and experience with a saved job, then see what to improve." />
    <div className="resume-grid">
      <section className="panel">
        <PanelHeader icon={FileUser} title="Résumé library" action={<button className="button secondary small icon-only" type="button" aria-label="Refresh résumés" onClick={() => setLibraryRevision((value) => value + 1)} disabled={loading || Boolean(action)}><RefreshCw size={16} /></button>} />
        <form className="form-stack" onSubmit={(event) => { event.preventDefault(); void upload(); }}>
          <div>
            <label htmlFor="resume-file">Résumé or CV file</label>
            <input id="resume-file" type="file" accept=".pdf,.docx,.txt" ref={fileInput} onChange={(event) => setFile(event.target.files?.[0] ?? null)} aria-describedby="resume-file-help" disabled={Boolean(action)} />
            <p className="field-hint" id="resume-file-help">Text-based PDF, DOCX, or UTF-8 TXT up to 5 MB. Files are stored in this app’s local database.</p>
          </div>
          <button className="button fit" disabled={!file || loading || Boolean(action)}>{action === "uploading" ? <Spinner /> : <Upload size={17} />}{action === "uploading" ? "Saving résumé…" : "Import résumé"}</button>
        </form>
        {libraryError && <Notice error>{libraryError}</Notice>}
        {notice && <Notice>{notice}</Notice>}
        <div className="result-block form-stack">
          {loading ? <p className="inline-status muted" role="status"><Spinner /> Loading résumés…</p> : resume ? <>
            <div>
              <label htmlFor="saved-resume">Saved résumé</label>
              <select id="saved-resume" value={resume.id} disabled={Boolean(action)} onChange={(event) => { setSelectedId(event.target.value); setConfirmRemove(false); setNotice(""); }}>
                {library.map(({ id, filename, created_at }) => <option key={id} value={id}>{filename} · {savedAt.format(new Date(created_at))}</option>)}
              </select>
              <p className="field-hint">{Math.max(1, Math.round(resume.size_bytes / 1024))} KB · Saved {jobDate(resume.created_at)}</p>
            </div>
            <div className="button-row">
              <a className="button secondary small" href={`/resumes/${resume.id}/file`}><Download size={16} /> Download original</a>
              <button className="button quiet small" type="button" disabled={Boolean(action) || confirmRemove} onClick={() => setConfirmRemove(true)}><Trash2 size={15} /> Remove</button>
            </div>
            {confirmRemove && <div className="notice" role="group" aria-label="Confirm résumé removal">
              <p>Remove {resume.filename} and its saved matches?</p>
              <div className="button-row resume-confirm-actions">
                <button className="button secondary small" type="button" disabled={Boolean(action)} onClick={() => setConfirmRemove(false)}>Cancel</button>
                <button className="button small" type="button" disabled={Boolean(action)} onClick={() => void remove()}>{action === "removing" ? "Removing…" : "Remove résumé"}</button>
              </div>
            </div>}
          </> : !libraryError && <p className="muted">Your saved résumés will appear here.</p>}
        </div>
      </section>

      <section className="panel">
        <PanelHeader icon={ScanText} title="Compare with a job" />
        {jobs.length === 0 ? <Empty icon={FileText} title="Add a job to compare">
          <button className="button small secondary" onClick={onNewJob}>Analyze a job</button>
        </Empty> : <>
          <label htmlFor="resume-job">Saved job</label>
          <select id="resume-job" value={job?.id ?? ""} disabled={Boolean(action)} onChange={(event) => setChosenJobId(event.target.value)}>
            <option value="">Choose a job</option>
            {jobs.map(({ id, title, company }) => <option value={id} key={id}>{title}{company ? ` · ${company}` : ""}</option>)}
          </select>
          {job && resume ? <Comparison key={`${job.id}-${resume.id}-${jobWorking}`} job={job} resume={resume} waiting={jobWorking} busy={Boolean(action)} onOpenJob={onOpenJob} setMatching={(matching) => setAction(matching ? "matching" : null)} /> :
            <p className="field-hint">{!resume ? "Import a résumé to start the comparison." : "Choose a saved job to compare with this résumé."}</p>}
        </>}
      </section>
    </div>
  </>;
}

function Comparison({ job, resume, waiting, busy, onOpenJob, setMatching }: {
  job: Job; resume: ResumeSummary; waiting: boolean; busy: boolean;
  onOpenJob: (job: Job) => void; setMatching: (value: boolean) => void;
}) {
  const [loading, setLoading] = useState(true);
  const [matching, setPending] = useState(false);
  const [ready, setReady] = useState(false);
  const [result, setResult] = useState<ResumeMatch | null>(null);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);
  const base = jobPath(job.id);
  const path = `${base}/resume-matches/${resume.id}`;

  useEffect(() => {
    if (waiting) return;
    let ignore = false;
    setLoading(true);
    setReady(false);
    setError("");
    void Promise.all([optional<Analysis>(`${base}/analysis`), optional<ResumeMatch>(path)])
      .then(([analysis, saved]) => {
        if (ignore) return;
        setReady(Boolean(analysis));
        setResult(saved);
      })
      .catch((cause) => { if (!ignore) setError(message(cause)); })
      .finally(() => { if (!ignore) setLoading(false); });
    return () => { ignore = true; };
  }, [base, path, reload, waiting]);

  async function match() {
    if (busy || waiting || loading || !ready) return;
    setMatching(true);
    setPending(true);
    setError("");
    try {
      setResult(await request<ResumeMatch>(path, {}));
    } catch (cause) {
      setError(message(cause));
    } finally {
      setPending(false);
      setMatching(false);
    }
  }

  return <div className="result-block">
    {waiting || loading ? <p className="muted inline-status" role="status"><Spinner /> {waiting ? "Waiting for job analysis…" : "Checking saved match…"}</p> : <>
      {error && <Notice error>{error}</Notice>}
      {!ready && !error && <Notice>
        Analyze this job to compare its requirements. <button className="text-link" type="button" disabled={busy} onClick={() => onOpenJob(job)}>Open job analysis</button>
      </Notice>}
      <div className="button-row">
        <button className="button" type="button" disabled={busy || !ready} onClick={() => void match()}>{matching ? <Spinner /> : <ScanText size={17} />}{matching ? "Comparing…" : result ? "Compare again" : "Compare résumé"}</button>
        <button className="button secondary small" type="button" disabled={busy} onClick={() => setReload((value) => value + 1)}><RefreshCw size={15} /> Refresh saved match</button>
      </div>
      {matching && <p className="field-hint" role="status">Ollama is reviewing the résumé against the job criteria.</p>}
      {result && <MatchResults result={result} />}
    </>}
  </div>;
}

function MatchResults({ result }: { result: ResumeMatch }) {
  const byId = new Map(result.assessments.map((row) => [row.id, row]));
  const scores = [
    { title: "Overall match", score: result.overall_score },
    { title: "Skills", score: result.skill_score },
    { title: "Experience", score: result.experience_score },
  ];
  return <div className="resume-results">
    <p className="sr-only" role="status">Saved match scores are available.</p>
    <dl className="resume-scores">{scores.map(({ title, score }) => <div key={title}>
      <dt>{title}</dt><dd>{score === null ? "Not scored" : <><strong>{score.toFixed(1)}</strong> / 100</>}</dd>
    </div>)}</dl>
    <p className="field-hint">Compared {jobDate(result.evaluated_at)} with {result.model}.</p>
    <details className="resume-method"><summary>How scoring works</summary>
      <p>Evidence earns full credit for a match and half for a partial match. The overall score weights skills at 60% and experience at 40%, using the available categories. Required skills carry more weight than preferred skills. A title-only job supports a role-experience comparison.</p>
    </details>
    <div className="result-block">
      <PanelHeader title="Recommended improvements" icon={Lightbulb} />
      <ol className="resume-recommendations">{result.recommendations.map(({ criterion_id, guidance }) => <li key={criterion_id}>
        <strong>{byId.get(criterion_id)?.requirement}</strong><p>{guidance}</p>
      </li>)}</ol>
    </div>
    <div className="result-block">
      <PanelHeader title="Matches and gaps" icon={ListChecks} />
      <ul className="resume-assessments">{result.assessments.map((row) => <Assessment key={row.id} row={row} />)}</ul>
    </div>
  </div>;
}

function Assessment({ row }: { row: ResumeAssessment }) {
  return <li>
    <div className="resume-criterion"><div><small>{kinds[row.kind]}</small><strong>{row.requirement}</strong></div>
      <span className={`pill ${row.status}`}>{statuses[row.status]}</span>
    </div>
    <p>{row.explanation}</p>
    {row.evidence.length > 0 && <details><summary>Résumé evidence ({row.evidence.length})</summary>
      {row.evidence.map((excerpt, index) => <blockquote key={index}>{excerpt}</blockquote>)}
    </details>}
  </li>;
}
