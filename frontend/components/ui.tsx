import { LoaderCircle } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

export function PanelHeader({ icon: Icon, title, action }: { icon: LucideIcon; title: string; action?: ReactNode }) {
  return <div className="panel-header">
    <div className="panel-heading"><span className="panel-icon"><Icon size={19} /></span><h2>{title}</h2></div>
    {action}
  </div>;
}

export function Empty({ icon: Icon, title, children }: { icon: LucideIcon; title: string; children: ReactNode }) {
  return <div className="empty-state">
    <span className="empty-icon"><Icon size={27} strokeWidth={1.6} /></span>
    <h3>{title}</h3><div>{children}</div>
  </div>;
}

export function Notice({ children, error = false }: { children: ReactNode; error?: boolean }) {
  return <div className={`notice${error ? " error" : ""}`} role={error ? "alert" : "status"}>{children}</div>;
}

export function Spinner() {
  return <LoaderCircle className="spinner" size={17} aria-hidden="true" />;
}

export function Tags({ items, tone = "green" }: { items: string[]; tone?: "green" | "neutral" }) {
  return <ul className={`tags ${tone}`}>
    {items.map((item, index) => <li key={`${item}-${index}`}>{item}</li>)}
  </ul>;
}

export function DetailList({ title, items }: { title: string; items: string[] }) {
  if (!items.length) return null;
  return <section className="detail-section"><h3>{title}</h3><ul className="detail-list">
    {items.map((item, index) => <li key={`${item}-${index}`}>{item}</li>)}
  </ul></section>;
}

export function PageHeading({ title, description }: { title: string; description: string }) {
  return <header className="page-heading"><h1>{title}</h1><p>{description}</p></header>;
}
