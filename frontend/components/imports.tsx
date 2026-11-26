import { useState } from "react";
import { Braces, BriefcaseBusiness, Download, Search } from "lucide-react";
import { message, request } from "@/lib/api";
import type { GreenhouseSearch, Job, JobImport } from "@/lib/types";
import { DetailList, Empty, Notice, PageHeading, PanelHeader, Spinner } from "./ui";

export function Imports({ onOpen, onImported, disabled }: { onOpen: (job: Job) => void; onImported: (job: Job) => void; disabled: boolean }) {
  const [tab, setTab] = useState<"html" | "greenhouse">("html");
  return <>
    <PageHeading title="Import jobs" description="Save a posting from copied HTML or a public Greenhouse job board." />
    <div className="segmented" role="group" aria-label="Import source">
      <button aria-pressed={tab === "html"} onClick={() => setTab("html")}><Braces size={16} /> Pasted HTML</button>
      <button aria-pressed={tab === "greenhouse"} onClick={() => setTab("greenhouse")}><BriefcaseBusiness size={16} /> Greenhouse</button>
    </div>
    {tab === "html" ? <HtmlImport onOpen={onOpen} onImported={onImported} disabled={disabled} /> : <Greenhouse onOpen={onOpen} onImported={onImported} disabled={disabled} />}
  </>;
}

type ImportActions = { onOpen: (job: Job) => void; onImported: (job: Job) => void; disabled: boolean };

function HtmlImport({ onOpen, onImported, disabled }: ImportActions) {
  const [html, setHtml] = useState("");
  const [url, setUrl] = useState("");
  const [parser, setParser] = useState("jsonld");
  const [jobIndex, setJobIndex] = useState("");
  const [result, setResult] = useState<JobImport | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function runImport() {
    setPending(true);
    setError("");
    setResult(null);
    try {
      const saved = await request<JobImport>("/jobs/from-html", {
        html, parser, source_url: url.trim() || null,
        job_index: parser === "jsonld" && jobIndex !== "" ? Number(jobIndex) : null,
      });
      setResult(saved);
      onImported(saved.job);
    } catch (cause) {
      setError(message(cause));
    } finally {
      setPending(false);
    }
  }

  return <section className="panel imports-panel">
    <PanelHeader icon={Braces} title="Import from HTML" />
    <form className="form-stack" onSubmit={(event) => { event.preventDefault(); if (!pending && !disabled) void runImport(); }}>
      <div><label htmlFor="job-html">Job posting HTML</label><textarea id="job-html" rows={9} value={html} onChange={(event) => setHtml(event.target.value)} maxLength={500_000} placeholder="Paste the HTML containing the job posting." required /></div>
      <div className="field-grid">
        <div><label htmlFor="html-parser">HTML format</label><select id="html-parser" value={parser} onChange={(event) => setParser(event.target.value)}><option value="jsonld">JSON-LD JobPosting</option><option value="example_html">Example HTML format</option></select></div>
        {parser === "jsonld" && <div><label htmlFor="html-index">Job index <span className="muted">(optional)</span></label><input id="html-index" type="number" min={0} value={jobIndex} onChange={(event) => setJobIndex(event.target.value)} placeholder="0 for the first posting" /></div>}
      </div>
      <div><label htmlFor="html-url">Source URL <span className="muted">(optional)</span></label><input id="html-url" type="url" value={url} onChange={(event) => setUrl(event.target.value)} placeholder="https://" /></div>
      <button className="button fit" disabled={pending || disabled || html.length < 20}>{pending ? <Spinner /> : <Download size={17} />} {pending ? "Importing…" : "Import posting"}</button>
    </form>
    {error && <Notice error>{error}</Notice>}
    {result && <Imported result={result} onOpen={onOpen} disabled={disabled} />}
  </section>;
}

function Greenhouse({ onOpen, onImported, disabled }: ImportActions) {
  const [board, setBoard] = useState("");
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<{ board: string; data: GreenhouseSearch } | null>(null);
  const [result, setResult] = useState<JobImport | null>(null);
  const [pending, setPending] = useState<"search" | number | null>(null);
  const [error, setError] = useState("");

  async function search() {
    setPending("search");
    setResults(null);
    setResult(null);
    setError("");
    try {
      const token = board.trim();
      const data = await request<GreenhouseSearch>("/jobs/search/greenhouse", { board_token: token, query: query.trim() });
      setResults({ board: token, data });
    } catch (cause) {
      setError(message(cause));
    } finally {
      setPending(null);
    }
  }

  async function save(id: number) {
    if (!results) return;
    setPending(id);
    setError("");
    setResult(null);
    try {
      const saved = await request<JobImport>("/jobs/import/greenhouse", { board_token: results.board, external_id: id });
      setResult(saved);
      onImported(saved.job);
    } catch (cause) {
      setError(message(cause));
    } finally {
      setPending(null);
    }
  }

  return <section className="panel imports-panel">
    <PanelHeader icon={BriefcaseBusiness} title="Search a Greenhouse board" />
    <form className="form-stack" onSubmit={(event) => { event.preventDefault(); if (pending === null) void search(); }}>
      <div className="field-grid">
        <div><label htmlFor="gh-board">Board token</label><input id="gh-board" value={board} onChange={(event) => setBoard(event.target.value)} placeholder="e.g. company-name" pattern="[A-Za-z0-9_\-]{1,80}" maxLength={80} required /><p className="field-hint">Use the company slug from its Greenhouse board URL.</p></div>
        <div><label htmlFor="gh-query">Search query</label><input id="gh-query" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="e.g. data analyst" minLength={2} maxLength={200} required /></div>
      </div>
      <button className="button fit" disabled={pending !== null || query.trim().length < 2 || !board.trim()}>{pending === "search" ? <Spinner /> : <Search size={17} />} {pending === "search" ? "Searching…" : "Search board"}</button>
    </form>
    {error && <Notice error>{error}</Notice>}
    {result && <Imported result={result} onOpen={onOpen} disabled={disabled} />}
    {results && <div className="result-block">
      <DetailList title="Board warnings" items={results.data.warnings} />
      {results.data.candidates.length ? <>
        <h3>{results.data.candidates.length} of {results.data.matched_count} matches</h3>
        <ul className="candidate-list">{results.data.candidates.map(({ external_id, data, location, warnings }) => <li key={external_id}>
          <div><strong>{data.title}</strong>{(data.company || location) && <p className="muted">{[data.company, location].filter(Boolean).join(" · ")}</p>}<DetailList title="Posting warnings" items={warnings} /></div>
          <button className="button secondary small" disabled={pending !== null || disabled} onClick={() => void save(external_id)}>{pending === external_id ? <Spinner /> : <Download size={15} />} Import</button>
        </li>)}</ul>
      </> : <Empty icon={Search} title="No matching postings">Try a different search query for this board.</Empty>}
    </div>}
  </section>;
}

function Imported({ result, onOpen, disabled }: { result: JobImport; onOpen: (job: Job) => void; disabled: boolean }) {
  return <Notice>
    <div className="imported-job"><strong>{result.job.title} {result.created === false ? "is already saved." : "was saved."}</strong>
      <button className="button secondary small" disabled={disabled} onClick={() => onOpen(result.job)}>Open saved job</button></div>
    <DetailList title="Import warnings" items={result.warnings} />
  </Notice>;
}
