import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Database, FileDown, FileUser, FolderOpen, Layers3, ScanText, Server, Target } from "lucide-react";
import { WorkflowPreview } from "./workflow-preview";
import styles from "./overview.module.css";

export const metadata: Metadata = {
  title: "Job Intelligence · Feature overview",
  description: "Explore local job analysis, résumé matching, relevance scoring, and interview project planning.",
};

const capabilities = [
  {
    name: "Job analysis", icon: ScanText, href: "/#analysis",
    description: "Turn a pasted posting into a role summary, required and preferred skills, responsibilities, and excerpts you can check against the source.",
  },
  {
    name: "Résumé matching", icon: FileUser, href: "/#resumes",
    description: "Compare a saved PDF, DOCX, or TXT résumé with a job. See separate skills and experience scores, supporting evidence, and what to improve.",
  },
  {
    name: "Relevance scoring", icon: Target, href: "/#relevance",
    description: "Compare a job with your search query using semantic similarity or add skill, work type, and hours criteria for a hybrid score. Revisit past runs in score history.",
  },
  {
    name: "Interview projects", icon: Layers3, href: "/#proposal",
    description: "Get a scoped proof-of-concept proposal with implementation steps and acceptance criteria. Evaluate how much of the role it demonstrates.",
  },
  {
    name: "Imports and saved jobs", icon: FolderOpen, href: "/#imports",
    description: "Import copied job-posting HTML or search a public Greenhouse board. Reopen listings and their saved results from your job library.",
  },
  {
    name: "PDF reports", icon: FileDown, href: "/#proposal",
    description: "Download a report that brings the saved job, analysis, proposal, and its linked evaluation together as they become available.",
  },
] as const;

export default function OverviewPage() {
  return <div className={styles.screen}>
    <a className="skip-link" href="#overview-content">Skip to content</a>
    <header className={styles.header}>
      <div className={`${styles.frame} ${styles.headerInner}`}>
        <Brand />
        <nav aria-label="Overview" className={styles.headerNav}>
          <a href="#capabilities">Capabilities</a>
          <a href="#workflow">Example workflow</a>
          <a href="#local">Local processing</a>
        </nav>
        <Link className={`${styles.action} ${styles.navAction}`} href="/">Open workspace</Link>
      </div>
    </header>

    <main id="overview-content" tabIndex={-1}>
      <section className={`${styles.frame} ${styles.hero}`}>
        <div className={styles.heroCopy}>
          <p className={styles.eyebrow}>Local AI for job seekers</p>
          <h1>Read the role.<br /><em>Show your fit.</em></h1>
          <p className={styles.lead}>Turn a job posting into clear requirements, see how your résumé matches, and plan a project to demonstrate your skills in an interview.</p>
          <div className={styles.actions}>
            <Link className={styles.action} href="/">Open workspace</Link>
            <a className={`${styles.action} ${styles.secondary}`} href="#workflow">See an example</a>
          </div>
        </div>
        <div className={styles.heroArt}>
          {/* Photo by Jodie Cook on Unsplash. https://unsplash.com/photos/e-uz4ozRqc0 */}
          <Image src="/overview-hero.webp" alt="A laptop, open notebook, and green plant on a sunlit desk" width={1280} height={854} sizes="(max-width: 820px) 100vw, 560px" unoptimized preload />
        </div>
      </section>

      <section className={`${styles.frame} ${styles.capabilities}`} id="capabilities" aria-labelledby="capabilities-title">
        <h2 id="capabilities-title">From job search to interview prep</h2>
        <div className={styles.capabilityGrid}>
          {capabilities.map(({ name, icon: Icon, description, href }) => (
            <Link className={styles.capability} key={name} href={href}>
              <span className={styles.icon}><Icon size={21} aria-hidden="true" /></span>
              <h3>{name}</h3>
              <p>{description}</p>
            </Link>
          ))}
        </div>
      </section>

      <section className={styles.workflow} id="workflow" aria-labelledby="workflow-title">
        <div className={styles.frame}>
          <header className={styles.workflowHeader}>
            <h2 id="workflow-title">See what one posting can tell you</h2>
            <p>Explore three outputs from an example Product Data Analyst posting.</p>
          </header>
          <WorkflowPreview />
        </div>
      </section>

      <section className={`${styles.frame} ${styles.local}`} id="local" aria-labelledby="local-title">
        <div className={styles.localPanel}>
          <div>
            <h2 id="local-title">Your workspace runs locally</h2>
            <p>Analyze postings and compare résumés on your computer. Return to your saved work whenever you reopen the app.</p>
            <Link className={styles.action} href="/">Open workspace</Link>
          </div>
          <dl className={styles.localDetails}>
            <div><Server size={21} aria-hidden="true" /><div><dt>Inference with Ollama</dt><dd>Local models analyze jobs, compare résumés, and evaluate project proposals.</dd></div></div>
            <div><Database size={21} aria-hidden="true" /><div><dt>Storage in SQLite</dt><dd>Jobs, résumé files, scores, proposals, and evaluations persist across restarts.</dd></div></div>
          </dl>
        </div>
      </section>
    </main>

    <footer className={styles.footer}>
      <div className={`${styles.frame} ${styles.footerInner}`}>
        <Brand />
        <nav aria-label="Footer"><Link href="/">Workspace</Link><a href="/docs">API documentation</a></nav>
      </div>
    </footer>
  </div>;
}

function Brand() {
  return <Link className={styles.brand} href="/overview">
    <span><ScanText size={23} strokeWidth={2} aria-hidden="true" /></span>Job Intelligence
  </Link>;
}
