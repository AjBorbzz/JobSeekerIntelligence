import { useEffect, useState } from "react";
import { ChartNoAxesColumnIncreasing, Clock3, FolderOpen, RefreshCw, Target } from "lucide-react";
import { jobDate, jobPath, label, message, request } from "@/lib/api";
import { workTypes } from "@/lib/types";
import type { Job, RelevanceRun, Score, WorkType } from "@/lib/types";
import { DetailList, Empty, Notice, PageHeading, PanelHeader, Spinner } from "./ui";

type Kind = RelevanceRun["kind"];

export function Relevance({ job, ready, working, onJobs, onAnalysis }: {
  job: Job | null; ready: boolean; working: boolean; onJobs: () => void; onAnalysis: () => void;
}) {
  const [kind, setKind] = useState<Kind>("hybrid");
  const [query, setQuery] = useState(job?.title ?? "");
  const [required, setRequired] = useState("");
  const [preferred, setPreferred] = useState("");
  const [types, setTypes] = useState<WorkType[]>([]);
  const [hours, setHours] = useState("");
  const [runs, setRuns] = useState<RelevanceRun[]>([]);
  const [latest, setLatest] = useState<{ kind: Kind; score: Score } | null>(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [historyError, setHistoryError] = useState("");
  const [hasMore, setHasMore] = useState(false);
  const base = job ? jobPath(job.id) : "";

  async function loadHistory(before?: number) {
    if (!base) return;
    setLoading(true);
    setHistoryError("");
    try {
      const page = await request<RelevanceRun[]>(`${base}/relevance-history?limit=20${before ? `&before_id=${before}` : ""}`);
      setRuns((previous) => before ? [...previous, ...page] : page);
      setHasMore(page.length === 20);
    } catch (cause) {
      setHistoryError(message(cause));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { if (base) void loadHistory(); }, [base]);

  async function score() {
    setBusy(true);
    setError("");
    const skills = (value: string) => value.split(",").map((skill) => skill.trim()).filter(Boolean);
    const payload = kind === "semantic" ? { query: query.trim() } : {
      query: query.trim(), required_skills: skills(required), preferred_skills: skills(preferred),
      work_types: types, max_hours_per_week: hours ? Number(hours) : null,
    };
    try {
      const result = await request<Score>(`${base}/${kind === "hybrid" ? "relevance" : "semantic-relevance"}`, payload);
      setLatest({ kind, score: result });
      await loadHistory();
    } catch (cause) {
      setError(`${message(cause)} If scoring fails, check the Ollama embedding model.`);
    } finally {
      setBusy(false);
    }
  }

  return <>
    <PageHeading title="Job relevance" description={job ? `Compare ${job.title} with your search criteria.` : "Compare job requirements with your search criteria."} />
    {!job ? <section className="panel"><Empty icon={FolderOpen} title="Open a saved job"><button className="button small" onClick={onJobs}>Browse saved jobs</button></Empty></section> : <div className="analysis-grid">
      <section className="panel">
        <PanelHeader icon={Target} title="Score a job" />
        {!ready && <Notice>{working ? "Job analysis is in progress." : <>Analyze this job to calculate a score. <button className="text-link" onClick={onAnalysis}>Open analysis</button></>}</Notice>}
        <div className="segmented" role="group" aria-label="Scoring method">
          <button aria-pressed={kind === "hybrid"} disabled={busy} onClick={() => setKind("hybrid")}>Hybrid</button>
          <button aria-pressed={kind === "semantic"} disabled={busy} onClick={() => setKind("semantic")}>Semantic</button>
        </div>
        <form className="form-stack" onSubmit={(event) => { event.preventDefault(); if (ready && !working && !busy) void score(); }}>
          <div><label htmlFor="relevance-query">Search query</label><input id="relevance-query" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="e.g. Python backend developer" maxLength={300} required /></div>
          {kind === "hybrid" && <>
            <div className="field-grid">
              <div><label htmlFor="required-skills">Required skills</label><input id="required-skills" value={required} onChange={(event) => setRequired(event.target.value)} placeholder="Python, SQL" /></div>
              <div><label htmlFor="preferred-skills">Preferred skills</label><input id="preferred-skills" value={preferred} onChange={(event) => setPreferred(event.target.value)} placeholder="FastAPI, Docker" /></div>
            </div>
            <fieldset><legend>Work types</legend><div className="check-list">{workTypes.map((type) => (
              <label key={type}><input type="checkbox" checked={types.includes(type)} onChange={(event) => setTypes(event.target.checked ? [...types, type] : types.filter((item) => item !== type))} /> {label(type)}</label>
            ))}</div></fieldset>
            <div><label htmlFor="max-hours">Maximum weekly hours <span className="muted">(optional)</span></label><input id="max-hours" type="number" min={1} max={168} step="any" value={hours} onChange={(event) => setHours(event.target.value)} /></div>
          </>}
          <button className="button fit" disabled={!ready || working || busy || query.trim().length < 2}>{busy ? <Spinner /> : <Target size={17} />} {busy ? "Scoring…" : "Calculate score"}</button>
        </form>
        {error && <Notice error>{error}</Notice>}
        {latest && <div className="result-block"><ScoreCard kind={latest.kind} score={latest.score} /></div>}
      </section>
      <section className="panel">
        <PanelHeader icon={Clock3} title="Score history" action={<button type="button" className="button small secondary icon-only" aria-label="Refresh score history" disabled={busy || loading} onClick={() => void loadHistory()}>{loading ? <Spinner /> : <RefreshCw size={16} />}</button>} />
        {historyError && <Notice error>{historyError}</Notice>}
        {!runs.length && !loading && !historyError && <Empty icon={ChartNoAxesColumnIncreasing} title="No scores yet">Your relevance runs will appear here.</Empty>}
        <ul className="history-list">{runs.map((run) => (
          <li key={run.id}><details><summary><span>{run.criteria.query || "Search query"}<small>{label(run.kind)} · {jobDate(run.saved_at)}</small></span><strong>{formatScore(run.result)}</strong></summary><ScoreCard kind={run.kind} score={run.result} compact /></details></li>
        ))}</ul>
        {hasMore && <button className="button secondary small" disabled={loading || busy} onClick={() => void loadHistory(runs.at(-1)?.id)}>Load older scores</button>}
      </section>
    </div>}
  </>;
}

function formatScore(score: Score) {
  const value = score.overall_score ?? score.semantic_score;
  return typeof value === "number" ? `${value.toFixed(1)} / 100` : "Unavailable";
}

function ScoreCard({ kind, score, compact = false }: { kind: Kind; score: Score; compact?: boolean }) {
  return <div className="score-card">
    {!compact && <div className="score-title"><h3>{label(kind)} relevance</h3><strong>{formatScore(score)}</strong></div>}
    {score.cosine_similarity !== undefined && <p>Cosine similarity {score.cosine_similarity.toFixed(4)} · {score.embedding_model}</p>}
    {score.components?.map((component) => <div className="meter" key={component.name}>
      <div><strong>{label(component.name)}</strong><span>{component.score.toFixed(1)} / 100</span></div>
      <progress max={100} value={component.score} aria-label={`${label(component.name)} score`} />
      <DetailList title="Details" items={component.details ?? []} />
    </div>)}
  </div>;
}
