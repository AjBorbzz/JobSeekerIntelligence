import { useEffect, useState } from "react";
import { ClipboardCheck, FileDown, FolderOpen, Layers3, RefreshCw, Sparkles } from "lucide-react";
import { jobPath, label, message, optional, request } from "@/lib/api";
import type { Evaluation, Job, Proposal } from "@/lib/types";
import { DetailList, Empty, Notice, PageHeading, PanelHeader, Spinner, Tags } from "./ui";

export function ProposalWorkspace({ job, ready, working, onJobs, onAnalysis }: {
  job: Job | null; ready: boolean; working: boolean; onJobs: () => void; onAnalysis: () => void;
}) {
  const [proposal, setProposal] = useState<Proposal | null>(null);
  const [evaluation, setEvaluation] = useState<Evaluation | null>(null);
  const [query, setQuery] = useState(job?.title ?? "");
  const [complexity, setComplexity] = useState("small");
  const [pending, setPending] = useState("");
  const [error, setError] = useState("");
  const [needsRefresh, setNeedsRefresh] = useState(Boolean(job));
  const base = job ? jobPath(job.id) : "";

  async function busy(action: string, callback: () => Promise<void>) {
    setPending(action);
    setError("");
    try {
      await callback();
      setNeedsRefresh(false);
    } catch (cause) {
      setError(`${message(cause)} Refresh saved results before trying again.`);
      setNeedsRefresh(true);
    } finally {
      setPending("");
    }
  }

  function refresh() {
    return busy("Loading…", async () => {
      const saved = await optional<Proposal>(`${base}/poc`);
      const assessment = saved ? await optional<Evaluation>(`${base}/poc/evaluation`) : null;
      setProposal(saved);
      setEvaluation(assessment);
    });
  }

  useEffect(() => { if (base) void refresh(); }, [base]);

  return <>
    <PageHeading title="Proof of concept" description={job ? `Plan and evaluate a small project for ${job.title}.` : "Plan a small project that demonstrates a job’s requirements."} />
    {!job ? <section className="panel"><Empty icon={FolderOpen} title="Open a saved job"><button className="button small" onClick={onJobs}>Browse saved jobs</button></Empty></section> : <>
      <section className="panel proposal-controls">
        <PanelHeader icon={Layers3} title="Project workspace" action={<div className="button-row">
          <button className="button secondary small" disabled={Boolean(pending)} onClick={() => void refresh()}><RefreshCw size={16} /> Refresh results</button>
          <a className="button secondary small" href={`${base}/report.pdf`}><FileDown size={16} /> Download PDF</a>
        </div>} />
        {!ready && <Notice>{working ? "Job analysis is in progress." : <>A saved analysis is needed to generate a proposal. <button className="text-link" onClick={onAnalysis}>Open analysis</button></>}</Notice>}
        <form className="form-stack" onSubmit={(event) => {
          event.preventDefault();
          if (pending || needsRefresh || !ready || working || proposal) return;
          void busy("Generating…", async () => {
            setProposal(await request<Proposal>(`${base}/poc`, { criteria: { query: query.trim() }, max_complexity: complexity }));
            setEvaluation(null);
          });
        }}>
          {!proposal && <div className="field-grid">
            <div><label htmlFor="poc-query">Search focus</label><input id="poc-query" value={query} onChange={(event) => setQuery(event.target.value)} maxLength={300} required /></div>
            <div><label htmlFor="poc-complexity">Maximum complexity</label><select id="poc-complexity" value={complexity} onChange={(event) => setComplexity(event.target.value)}><option value="mini">Mini</option><option value="small">Small</option><option value="medium">Medium</option></select></div>
          </div>}
          {!proposal && <button className="button fit" disabled={!ready || working || Boolean(pending) || needsRefresh || query.trim().length < 2}><Sparkles size={17} /> Generate proposal</button>}
          {proposal && !evaluation && <button className="button fit" type="button" disabled={Boolean(pending) || needsRefresh} onClick={() => void busy("Evaluating…", async () => {
            setEvaluation(await request<Evaluation>(`${base}/poc/evaluate`, {}));
          })}><ClipboardCheck size={17} /> Evaluate proposal</button>}
        </form>
        {pending && <p className="inline-status muted" role="status"><Spinner />{pending}</p>}
        {error && <Notice error>{error}</Notice>}
      </section>
      {proposal && <div className="analysis-grid">
        <section className="panel"><PanelHeader icon={Layers3} title="Saved proposal" /><ProposalDetails proposal={proposal} /></section>
        <section className="panel"><PanelHeader icon={ClipboardCheck} title="Coverage evaluation" />
          {evaluation ? <EvaluationDetails evaluation={evaluation} /> : <Empty icon={ClipboardCheck} title="Ready for evaluation">Evaluate the proposal to see which requirements it covers.</Empty>}
        </section>
      </div>}
    </>}
  </>;
}

function ProposalDetails({ proposal }: { proposal: Proposal }) {
  return <div className="analysis-details">
    <h3>{proposal.project_name}</h3><p>{proposal.objective}</p>
    <Tags items={[label(proposal.complexity), `Job relevance ${proposal.job_relevance_score.toFixed(1)} / 100`]} />
    <section className="detail-section"><h3>Problem and fit</h3><p>{proposal.problem_statement}</p><p>{proposal.why_relevant}</p></section>
    <section className="detail-section"><h3>Technology stack</h3><Tags items={proposal.tech_stack} /></section>
    <DetailList title="Features" items={proposal.features.map(({ name, description }) => `${name} · ${description}`)} />
    <details><summary>Architecture and implementation</summary>
      <DetailList title="Architecture" items={proposal.architecture.map(({ name, responsibility, technologies }) => `${name} · ${responsibility}${technologies.length ? ` (${technologies.join(", ")})` : ""}`)} />
      <DetailList title="Data flow" items={proposal.data_flow} />
      <DetailList title="Implementation steps" items={proposal.implementation_steps.map(({ order, title, description }) => `${order}. ${title} · ${description}`)} />
      <DetailList title="Job alignment" items={proposal.alignment.map(({ job_requirement, project_evidence }) => `${job_requirement} · ${project_evidence}`)} />
    </details>
    <section className="detail-section"><h3>Demo scenario</h3><p>{proposal.demo_scenario}</p></section>
    <DetailList title="Acceptance criteria" items={proposal.acceptance_criteria} />
    <DetailList title="Out of scope" items={proposal.out_of_scope} />
  </div>;
}

function EvaluationDetails({ evaluation }: { evaluation: Evaluation }) {
  return <div className="analysis-details">
    <Tags items={[`POC relevance ${evaluation.poc_relevance_score.toFixed(1)} / 100`, `Coverage ${evaluation.requirement_coverage_score.toFixed(1)} / 100`]} />
    <p>{evaluation.summary}</p>
    <DetailList title="Strengths" items={evaluation.strengths} />
    <DetailList title="Gaps" items={evaluation.gaps} />
    <DetailList title="Unnecessary complexity" items={evaluation.unnecessary_complexity} />
    <DetailList title="Matched skills" items={evaluation.matched_required_skills} />
    <DetailList title="Missing skills" items={evaluation.missing_required_skills} />
    <details><summary>Requirement evidence ({evaluation.requirement_evaluations.length})</summary>
      <ul className="evidence-list">{evaluation.requirement_evaluations.map((item) => <li key={item.requirement_id}>
        <strong>{label(item.requirement_id)} · {label(item.status)}</strong><p>{item.explanation}</p>
        {item.project_evidence.map((quote, index) => <blockquote key={`${quote}-${index}`}>{quote}</blockquote>)}
      </li>)}</ul>
    </details>
  </div>;
}
