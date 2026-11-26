import Image from "next/image";
import { BriefcaseBusiness, ClipboardPaste, FileText, FileUser, ListChecks, ScanText, Sparkles, Target } from "lucide-react";
import type { ReactNode } from "react";
import { jobDate, label } from "@/lib/api";
import type { Analysis, Job } from "@/lib/types";
import { DetailList, Empty, Notice, PanelHeader, Spinner, Tags } from "./ui";

const example = `Product Data Analyst\n\nNorthstar Studio is hiring a full-time Product Data Analyst to help our product team understand onboarding and retention.\n\nYou will write SQL queries, build dashboards, and share findings with product managers. Experience with SQL and data visualization is required. Python and experimentation experience are preferred.\n\nYour first deliverable is a weekly dashboard that tracks activation and explains where new users drop off.`;

export function Analyze({ draft, onDraft, submit, retry, working, job, analysis, error, recovery, onRelevance, onResume }: {
  draft: string; onDraft: (value: string) => void; submit: () => void; retry: () => void;
  working: string | null; job: Job | null; analysis: Analysis | null; error: string; recovery: ReactNode;
  onRelevance: () => void; onResume: () => void;
}) {
  const count = Array.from(draft.trim()).length;
  return <>
    <section className="hero">
      <Image src="/analysis-hero.webp" alt="" width={1050} height={700} className="hero-art" preload unoptimized />
      <div className="hero-content">
        <p className="hero-label"><Sparkles size={17} aria-hidden="true" /> Local AI analysis</p>
        <h1>Understand the role.</h1>
        <p>Paste a job title or description to extract the skills, responsibilities, and evidence that matter.</p>
      </div>
    </section>
    <div className="analysis-grid">
      <section className="panel input-panel">
        <PanelHeader icon={ClipboardPaste} title="Job input" action={<button className="button quiet small" disabled={Boolean(working || recovery)} onClick={() => onDraft(example)}>Use an example</button>} />
        <form onSubmit={(event) => { event.preventDefault(); submit(); }}>
          <label htmlFor="job-text">Role title or description</label>
          <textarea id="job-text" className="job-text" rows={8} value={draft} onChange={(event) => onDraft(event.target.value)} readOnly={Boolean(working || recovery)} placeholder={"e.g. Senior Python Developer\n\nOr paste the full posting, including responsibilities and requirements."} aria-describedby="job-count" />
          <div className="input-footer">
            <span className={`character-count${count > 20_000 ? " limit" : ""}`} id="job-count">{count.toLocaleString("en-US")} / 20,000 characters</span>
            <button className="button" disabled={Boolean(working || recovery) || count < 2 || count > 20_000}>
              {working === "normalizing" ? <Spinner /> : <Sparkles size={17} />} {working === "normalizing" ? "Normalizing…" : "Analyze job"}
            </button>
          </div>
        </form>
        {error && <Notice error>{error}</Notice>}
        {recovery}
      </section>
      <section className="panel results-panel" aria-busy={Boolean(working)}>
        <PanelHeader icon={ListChecks} title="Analysis results" />
        {working === "normalizing" && <Empty icon={ScanText} title="Reading the posting"><span className="inline-status"><Spinner /> Normalizing job details with Ollama.</span></Empty>}
        {working !== "normalizing" && job && <>
          <JobDetails job={job} />
          {working ? <p className="inline-status muted" role="status"><Spinner /> {working === "opening" ? "Loading saved analysis…" : "Analyzing with Ollama…"}</p> : analysis ? (
            <><AnalysisDetails analysis={analysis} /><div className="button-row">
              <button className="button secondary small" onClick={onRelevance}><Target size={16} /> Check relevance</button>
              <button className="button secondary small" onClick={onResume}><FileUser size={16} /> Match résumé</button>
            </div></>
          ) : <button className="button secondary small" onClick={retry}><Sparkles size={16} /> Analyze saved job</button>}
        </>}
        {!job && !working && <Empty icon={FileText} title="Ready for analysis">Your role summary, skills, and supporting excerpts will appear here.</Empty>}
      </section>
    </div>
  </>;
}

function JobDetails({ job }: { job: Job }) {
  let source: URL | null = null;
  if (job.source_url) {
    try {
      const url = new URL(job.source_url);
      if (["http:", "https:"].includes(url.protocol) && !url.username && !url.password) source = url;
    } catch { /* The original source remains available in job data. */ }
  }
  const facts = [
    ["Company", job.company],
    ["Work type", job.type_of_work !== "unknown" ? label(job.type_of_work) : null],
    ["Weekly hours", job.hours_per_week],
    ["Salary", job.salary],
    ["Updated", job.date_updated ? jobDate(job.date_updated) : null],
  ].filter(([, value]) => value != null && value !== "");
  return <div className="job-details">
    <div className="record-heading"><BriefcaseBusiness size={18} /><h3>{job.title}</h3></div>
    {facts.length > 0 && <dl className="facts">{facts.map(([key, value]) => <div key={key}><dt>{key}</dt><dd>{value}</dd></div>)}</dl>}
    {source && <a className="text-link" href={source.href} target="_blank" rel="noopener noreferrer">Original posting</a>}
    <details><summary>Source text</summary><p className="source-text">{job.job_overview}</p></details>
  </div>;
}

function AnalysisDetails({ analysis }: { analysis: Analysis }) {
  return <div className="analysis-details">
    <p className="sr-only" role="status">Job analysis saved.</p>
    <div className="section-label"><span>{analysis.role_category || "Role summary"}</span>{analysis.seniority !== "unknown" && <span className="pill">{label(analysis.seniority)}</span>}</div>
    <p>{analysis.role_summary}</p>
    {([ ["Required skills", analysis.required_skills], ["Preferred skills", analysis.preferred_skills], ["Technology stack", analysis.tech_stack] ] as const).map(([title, values]) => values.length > 0 && (
      <section className="detail-section" key={title}><h3>{title}</h3><Tags items={values} tone={title === "Required skills" ? "green" : "neutral"} /></section>
    ))}
    <DetailList title="Responsibilities" items={analysis.responsibilities} />
    <DetailList title="Employer pain points" items={analysis.employer_pain_points} />
    {analysis.business_problem && <section className="detail-section"><h3>Business problem</h3><p>{analysis.business_problem}</p></section>}
    <DetailList title="Expected deliverables" items={analysis.expected_deliverables} />
    {analysis.evidence.length > 0 && <details><summary>Supporting excerpts ({analysis.evidence.length})</summary>
      <ul className="evidence-list">{analysis.evidence.map(({ claim, source_text }, index) => <li key={`${claim}-${index}`}><strong>{claim}</strong><blockquote>{source_text}</blockquote></li>)}</ul>
    </details>}
  </div>;
}
