"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Activity, BriefcaseBusiness, ChevronRight, CircleCheck, CodeXml, FileText, FileUser, FolderOpen, Info, Layers3, RefreshCw, ScanText, Target, Upload, WifiOff } from "lucide-react";
import { ApiError, jobDate, jobPath, label, message, optional, request } from "@/lib/api";
import type { Analysis, Job } from "@/lib/types";
import { Analyze } from "./analyze";
import { Imports } from "./imports";
import { ProposalWorkspace } from "./proposal";
import { Relevance } from "./relevance";
import { ResumeWorkspace } from "./resumes";
import { Empty, Notice, PageHeading, PanelHeader, Spinner } from "./ui";

const navigation = [
  { key: "analysis", title: "Analyze job", icon: ScanText },
  { key: "jobs", title: "Saved jobs", icon: FolderOpen },
  { key: "relevance", title: "Relevance", icon: Target },
  { key: "resumes", title: "Résumés", icon: FileUser },
  { key: "proposal", title: "Proof of concept", icon: Layers3 },
  { key: "imports", title: "Import jobs", icon: Upload },
] as const;
type Section = typeof navigation[number]["key"];

type Operation = "normalizing" | "analyzing" | "opening";

export function Workspace() {
  const [section, setSection] = useState<Section>("analysis");
  const [jobs, setJobs] = useState<Job[]>([]);
  const [jobsLoading, setJobsLoading] = useState(true);
  const [jobsError, setJobsError] = useState("");
  const [draft, setDraft] = useState("");
  const [job, setJob] = useState<Job | null>(null);
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [error, setError] = useState("");
  const [unconfirmed, setUnconfirmed] = useState(false);
  const [working, setWorking] = useState<Operation | null>(null);
  const [connected, setConnected] = useState<boolean | null>(null);
  const [checking, setChecking] = useState(false);

  function navigate(next: Section) {
    setSection(next);
    if (window.location.hash !== `#${next}`) window.location.hash = next;
    window.scrollTo({ top: 0 });
  }

  useEffect(() => {
    const readSection = () => {
      const match = navigation.find(({ key }) => `#${key}` === window.location.hash);
      if (match) setSection(match.key);
      else if (!window.location.hash) setSection("analysis");
    };
    readSection();
    window.addEventListener("hashchange", readSection);
    void refreshJobs();
    void checkConnection();
    return () => window.removeEventListener("hashchange", readSection);
  }, []);

  async function checkConnection() {
    setChecking(true);
    try {
      const result = await request<{ status: string }>("/health");
      setConnected(result.status === "ok");
    } catch {
      setConnected(false);
    } finally {
      setChecking(false);
    }
  }

  async function refreshJobs() {
    setJobsLoading(true);
    setJobsError("");
    try {
      const stored = await request<Job[]>("/jobs");
      setJobs(stored.reverse());
    } catch (cause) {
      setJobsError(message(cause));
    } finally {
      setJobsLoading(false);
    }
  }

  function rememberJob(stored: Job) {
    setJobs((previous) => previous.some(({ id }) => id === stored.id)
      ? previous.map((item) => item.id === stored.id ? stored : item)
      : [stored, ...previous]);
  }

  function selectJob(stored: Job) {
    setJob(stored);
    setAnalysis(null);
    rememberJob(stored);
  }

  async function runAnalysis(stored: Job, readFirst: boolean) {
    setWorking("analyzing");
    const path = jobPath(stored.id);
    try {
      const existing = readFirst ? await optional<Analysis>(`${path}/analysis`) : null;
      setAnalysis(existing ?? await request<Analysis>(`${path}/analyze`, {}));
    } catch (cause) {
      const reason = cause instanceof ApiError && cause.status < 500
        ? message(cause) : "Check that Ollama is running with gemma4:12b, then retry analysis.";
      setError(`The job was saved. ${reason}`);
    }
  }

  async function submitDraft() {
    if (working || unconfirmed) return;
    const text = draft.trim();
    const length = Array.from(text).length;
    setError("");
    if (length < 2 || length > 20_000) {
      setError("Enter a role title or job description between 2 and 20,000 characters.");
      return;
    }
    setWorking("normalizing");
    try {
      const stored = await request<Job>("/jobs/manual", { text });
      selectJob(stored);
      setDraft("");
      await runAnalysis(stored, false);
    } catch (cause) {
      if (cause instanceof ApiError && [422, 502, 503].includes(cause.status)) {
        setError(message(cause));
      } else {
        setUnconfirmed(true);
        setError("The save could not be confirmed. Check Saved jobs for the posting before submitting it again.");
      }
    } finally {
      setWorking(null);
    }
  }

  async function openJob(stored: Job) {
    if (working) return;
    selectJob(stored);
    if (unconfirmed && stored.job_overview === draft.trim()) {
      setUnconfirmed(false);
      setDraft("");
    }
    setError("");
    setWorking("opening");
    navigate("analysis");
    try {
      setAnalysis(await optional<Analysis>(`${jobPath(stored.id)}/analysis`));
    } catch (cause) {
      setError(message(cause));
    } finally {
      setWorking(null);
    }
  }

  async function retryAnalysis() {
    if (working || !job) return;
    setError("");
    try {
      await runAnalysis(job, true);
    } finally {
      setWorking(null);
    }
  }

  const active = navigation.find(({ key }) => key === section)!;
  const recovery = unconfirmed ? (
    <div className="button-row">
      <button className="button small" onClick={() => { void refreshJobs(); navigate("jobs"); }}>Check saved jobs</button>
      <button className="button small secondary" onClick={() => { setUnconfirmed(false); setError(""); }}>Return to draft</button>
    </div>
  ) : null;

  return <div className="shell">
    <a className="skip-link" href="#main-content">Skip to content</a>
    <aside className="sidebar">
      <a className="brand" href="#analysis" onClick={(event) => { event.preventDefault(); navigate("analysis"); }}>
        <span className="brand-icon"><ScanText size={23} strokeWidth={2.1} /></span>
        <span>Job Intelligence</span>
      </a>
      <nav aria-label="Workspace" className="main-nav">
        <Link href="/overview"><Info size={19} strokeWidth={1.8} aria-hidden="true" /><span>Overview</span></Link>
        {navigation.map(({ key, title, icon: Icon }) => (
          <a key={key} href={`#${key}`} aria-current={key === section ? "page" : undefined} onClick={(event) => { event.preventDefault(); navigate(key); }}>
            <Icon size={19} strokeWidth={1.8} /><span>{title}</span>
          </a>
        ))}
      </nav>
      <div className="sidebar-foot">
        {job && <button className="active-job" onClick={() => navigate("analysis")}>
          <BriefcaseBusiness size={18} /><span><small>Active job</small><strong>{job.title}</strong></span>
        </button>}
        <a className="docs-link" href="/docs" target="_blank" rel="noopener noreferrer"><CodeXml size={18} />API documentation</a>
      </div>
    </aside>
    <div className="workspace">
      <header className="topbar">
        <div className="breadcrumb"><span>Workspace</span><ChevronRight size={15} aria-hidden="true" /><strong>{active.title}</strong></div>
        <button className={`connection ${connected === false ? "offline" : ""}`} disabled={checking} onClick={() => void checkConnection()} title="Check FastAPI connection">
          {checking ? <Spinner /> : connected === false ? <WifiOff size={15} /> : connected ? <CircleCheck size={15} /> : <Activity size={15} />}
          {checking ? "Checking API" : connected === false ? "API offline" : connected ? "API connected" : "Check API"}
        </button>
      </header>
      <main className="main" id="main-content" tabIndex={-1}>
        {section === "analysis" && <>
          <Analyze draft={draft} onDraft={setDraft} submit={submitDraft} retry={retryAnalysis} working={working} job={job} analysis={analysis} error={error} recovery={recovery} onRelevance={() => navigate("relevance")} onResume={() => navigate("resumes")} />
          <section className="panel recent-jobs">
            <PanelHeader title="Recent jobs" icon={FolderOpen} action={<button className="button small secondary" onClick={() => navigate("jobs")}>View all jobs</button>} />
            {jobsLoading && !jobs.length ? <p className="muted inline-status"><Spinner /> Loading jobs…</p> : jobsError && !jobs.length ? <Notice error>{jobsError}</Notice> : jobs.length ? (
              <JobRows jobs={jobs.slice(0, 3)} onOpen={openJob} disabled={Boolean(working)} />
            ) : <p className="muted">Jobs you save will appear here.</p>}
          </section>
        </>}
        {section === "jobs" && <SavedJobs jobs={jobs} loading={jobsLoading} error={jobsError} refresh={refreshJobs} onOpen={openJob} disabled={Boolean(working)} onNew={() => navigate("analysis")} />}
        {section === "imports" && <Imports onOpen={openJob} onImported={rememberJob} disabled={Boolean(working)} />}
        {section === "relevance" && <Relevance key={job?.id ?? "relevance"} job={job} ready={Boolean(analysis)} working={Boolean(working)} onJobs={() => navigate("jobs")} onAnalysis={() => navigate("analysis")} />}
        {section === "resumes" && <ResumeWorkspace jobs={jobs} activeJob={job} onOpenJob={openJob} onNewJob={() => navigate("analysis")} jobWorking={Boolean(working)} />}
        {section === "proposal" && <ProposalWorkspace key={job?.id ?? "proposal"} job={job} ready={Boolean(analysis)} working={Boolean(working)} onJobs={() => navigate("jobs")} onAnalysis={() => navigate("analysis")} />}
      </main>
    </div>
  </div>;
}

function JobRows({ jobs, onOpen, disabled }: { jobs: Job[]; onOpen: (job: Job) => void; disabled: boolean }) {
  return <ul className="job-rows">{jobs.map((job) => (
    <li key={job.id}>
      <button className="job-row" onClick={() => onOpen(job)} disabled={disabled}>
        <span className="row-icon"><FileText size={19} /></span>
        <span className="job-row-name"><strong>{job.title}</strong><span>{[job.company, job.type_of_work !== "unknown" ? label(job.type_of_work) : null].filter(Boolean).join(" · ") || "Manual or imported posting"}</span></span>
        <span className="job-row-date">{jobDate(job.created_at)}</span>
        <ChevronRight size={17} className="row-chevron" aria-hidden="true" />
      </button>
    </li>
  ))}</ul>;
}

function SavedJobs({ jobs, loading, error, refresh, onOpen, disabled, onNew }: {
  jobs: Job[]; loading: boolean; error: string; refresh: () => void; onOpen: (job: Job) => void; disabled: boolean; onNew: () => void;
}) {
  const [filter, setFilter] = useState("");
  const query = filter.trim().toLowerCase();
  const matching = jobs.filter((job) => `${job.title} ${job.company ?? ""}`.toLowerCase().includes(query));
  return <>
    <PageHeading title="Saved jobs" description="Reopen a job to review its analysis, relevance history, and proposal." />
    <section className="panel">
      <PanelHeader icon={FolderOpen} title="Job library" action={<button className="button small secondary" onClick={refresh} disabled={loading}>{loading ? <Spinner /> : <RefreshCw size={15} />} Refresh</button>} />
      <label htmlFor="job-filter">Filter by title or company</label>
      <input type="search" id="job-filter" value={filter} onChange={(event) => setFilter(event.target.value)} placeholder="Search saved jobs" />
      {error && <Notice error>{error}</Notice>}
      {loading && !jobs.length ? <p className="inline-status muted"><Spinner /> Loading jobs…</p> : matching.length ? <JobRows jobs={matching} onOpen={onOpen} disabled={disabled} /> : !error && (
        <Empty icon={FolderOpen} title={jobs.length ? "No matching jobs" : "No saved jobs yet"}>
          {jobs.length ? <button className="button secondary small" onClick={() => setFilter("")}>Clear filter</button> : <button className="button small" onClick={onNew}>Analyze a job</button>}
        </Empty>
      )}
    </section>
  </>;
}
