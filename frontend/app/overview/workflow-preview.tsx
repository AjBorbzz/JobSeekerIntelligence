"use client";

import { useRef, useState } from "react";
import type { KeyboardEvent } from "react";
import { ChartNoAxesColumnIncreasing, ClipboardList, Layers3, ScanText } from "lucide-react";
import styles from "./overview.module.css";

const steps = [
  {
    id: "job", title: "Analyze a job", icon: ScanText,
    heading: "Find the requirements in the posting",
    description: "Paste a role or its full description. Review the extracted requirements and check the source excerpts before using them to prepare.",
  },
  {
    id: "resume", title: "Match a résumé", icon: ClipboardList,
    heading: "See which skills your résumé shows",
    description: "Compare a saved résumé against the analyzed job. Review the evidence for each match and use the gaps to decide what to clarify or add.",
  },
  {
    id: "project", title: "Plan a project", icon: Layers3,
    heading: "Build something you can demonstrate",
    description: "Generate a project proposal around the job requirements and choose how much complexity you can take on. Evaluate the proposal’s coverage before you start building.",
  },
] as const;

export function WorkflowPreview() {
  const [selected, setSelected] = useState(0);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const active = steps[selected];

  function moveFocus(event: KeyboardEvent<HTMLButtonElement>) {
    const nextIndex: Record<string, number> = {
      ArrowLeft: (selected + steps.length - 1) % steps.length,
      ArrowRight: (selected + 1) % steps.length,
      Home: 0,
      End: steps.length - 1,
    };
    const next = nextIndex[event.key];
    if (typeof next !== "number") return;
    event.preventDefault();
    setSelected(next);
    tabs.current[next]?.focus();
  }

  return <div className={styles.preview}>
    <div className={styles.tabs} role="tablist" aria-label="Example workflow">
      {steps.map(({ id, title, icon: Icon }, index) => <button
        key={id} id={`overview-tab-${id}`} type="button" role="tab"
        aria-selected={index === selected} aria-controls={`overview-panel-${id}`}
        tabIndex={index === selected ? 0 : -1} onClick={() => setSelected(index)} onKeyDown={moveFocus}
        ref={(tab) => { tabs.current[index] = tab; }}
      ><Icon size={17} aria-hidden="true" /> {title}</button>)}
    </div>
    {steps.map(({ id, heading, description }) => <div
      key={id} id={`overview-panel-${id}`} className={styles.tabPanel} role="tabpanel"
      aria-labelledby={`overview-tab-${id}`} tabIndex={0} hidden={id !== active.id}
    >
      <div className={styles.previewCopy}><h3>{heading}</h3><p>{description}</p></div>
      <div className={styles.sample}>
        <div className={styles.sampleHeader}><ChartNoAxesColumnIncreasing aria-hidden="true" size={17} /><span>Illustrative results</span></div>
        {id === "job" ? <ExampleAnalysis /> : id === "resume" ? <ExampleResume /> : <ExampleProject />}
      </div>
    </div>)}
  </div>;
}

function ExampleAnalysis() {
  return <>
    <h4>Product Data Analyst</h4>
    <p>Measure onboarding and retention for a product team.</p>
    <dl className={styles.sampleRows}>
      <div><dt>Required skills</dt><dd><span className={styles.tag}>SQL</span><span className={styles.tag}>Data visualization</span></dd></div>
      <div><dt>Expected deliverable</dt><dd>A weekly activation dashboard</dd></div>
    </dl>
    <blockquote>“Your first deliverable is a weekly dashboard that tracks activation and explains where new users drop off.”</blockquote>
  </>;
}

function ExampleResume() {
  return <>
    <h4>Résumé match</h4>
    <dl className={styles.exampleScores}>
      <div><dt>Overall</dt><dd>94<span> / 100</span></dd></div>
      <div><dt>Skills</dt><dd>90<span> / 100</span></dd></div>
      <div><dt>Experience</dt><dd>100<span> / 100</span></dd></div>
    </dl>
    <dl className={styles.sampleRows}>
      <div><dt>Evidence for SQL</dt><dd>“Built weekly SQL dashboards.”</dd></div>
      <div><dt>Gap to review</dt><dd>Experimentation. Add a real example if you’ve run or evaluated an experiment.</dd></div>
    </dl>
  </>;
}

function ExampleProject() {
  return <>
    <div className={styles.projectTitle}><h4>Activation dashboard</h4><span className={styles.tag}>Small</span></div>
    <p>Use a sample event dataset to measure where new users drop off during onboarding.</p>
    <dl className={styles.sampleRows}>
      <div><dt>Demo</dt><dd>Show the signup funnel and explain its biggest drop-off.</dd></div>
      <div><dt>Acceptance criterion</dt><dd>SQL results reproduce the dashboard’s activation rate.</dd></div>
    </dl>
  </>;
}
