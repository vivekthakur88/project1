"use client";

import Link from "next/link";
import { ArrowDownRight, ArrowRight, ArrowUpRight, Check, CircleHelp, Crosshair, X } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useEffect, useId, useRef, type ReactNode } from "react";
import type { Severity } from "@/orbit/shared";

export function OrbitLogo() {
  return <svg width="36" height="36" viewBox="0 0 36 36" aria-hidden="true" fill="none">
    <rect x=".5" y=".5" width="35" height="35" rx="9" fill="#102b32" stroke="#255056"/>
    <circle cx="18" cy="18" r="7.4" stroke="#52ecd4" strokeWidth="1.35"/>
    <ellipse cx="18" cy="18" rx="12.9" ry="4.6" transform="rotate(-37 18 18)" stroke="#52ecd4" strokeWidth="1.4"/>
    <circle cx="18" cy="18" r="1.65" fill="#74f5e1"/><circle cx="27.05" cy="10.85" r="1.9" fill="#82ffe9" stroke="#102b32" strokeWidth=".65"/>
  </svg>;
}

export function IconTile({ icon: Icon, tone = "cyan", className = "" }: { icon: LucideIcon; tone?: string; className?: string }) {
  return <span className={`icon-tile tone-${tone} ${className}`}><Icon size={17} strokeWidth={1.75} aria-hidden="true"/></span>;
}

export function RiskBadge({ risk, label }: { risk: Severity; label?: string }) {
  return <span className={`risk-badge risk-${risk}`}><i/>{label ?? (risk === "high" ? "High risk" : risk === "elevated" ? "Elevated" : "Normal")}</span>;
}

export function Pill({ children, tone = "muted" }: { children: ReactNode; tone?: string }) {
  return <span className={`pill pill-${tone}`}>{children}</span>;
}

export function PageHeading({ kicker, title, description, children }: { kicker: string; title: string; description: string; children?: ReactNode }) {
  return <div className="page-heading">
    <div><div className="eyebrow"><span/>{kicker}</div><h1>{title}</h1><p>{description}</p></div>
    {children && <div className="page-actions">{children}</div>}
  </div>;
}

export function PanelHead({ title, subtitle, children, icon: Icon }: { title: string; subtitle?: string; children?: ReactNode; icon?: LucideIcon }) {
  return <div className="panel-head"><div className="panel-heading-content">
    {Icon && <Icon className="panel-title-icon" size={18} strokeWidth={1.75} aria-hidden="true"/>}
    <div><h2>{title}</h2>{subtitle && <p>{subtitle}</p>}</div>
  </div>{children && <div className="panel-head-actions">{children}</div>}</div>;
}

export function ActionLink({ href, children, primary = false, icon: Icon, className = "" }: { href: string; children: ReactNode; primary?: boolean; icon?: LucideIcon; className?: string }) {
  return <Link className={`${primary ? "primary-btn" : "outline-btn"} ${className}`} href={href}>{Icon && <Icon size={16} aria-hidden="true"/>}{children}</Link>;
}

export function TextLink({ href, children }: { href: string; children: ReactNode }) {
  return <Link className="text-link" href={href}>{children}<ArrowRight size={15} strokeWidth={1.9} aria-hidden="true"/></Link>;
}

export function Sparkline({ values, tone = "cyan" }: { values: number[]; tone?: string }) {
  const id = useId();
  const min = Math.min(...values); const max = Math.max(...values); const span = Math.max(.001, max - min);
  const points = values.length === 1 ? [[0, 19], [76, 19]] : values.map((v, i) => [i * 78 / (values.length - 1), max === min ? 19 : 31 - (v - min) * 24 / span]);
  const line = points.map(([x, y], i) => `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const [x, y] = points[points.length - 1];
  return <svg viewBox="-2 0 84 43" className={`sparkline tone-${tone}`} fill="none" aria-hidden="true">
    <defs><linearGradient id={id} x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="currentColor" stopOpacity=".25"/><stop offset="100%" stopColor="currentColor" stopOpacity="0"/></linearGradient></defs>
    <path d={`${line} L${x},42 L0,42 Z`} fill={`url(#${id})`}/><path d={line} stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"/>
    <circle cx={x} cy={y} r="2.1" fill="currentColor"/>
  </svg>;
}

export function Delta({ amount, label, reverse = false }: { amount: number; label?: string; reverse?: boolean }) {
  const UpDown = amount > 0 ? ArrowUpRight : ArrowDownRight;
  return amount !== 0 ? <span className={`delta ${((amount < 0) !== reverse) ? "good" : "caution"}`}><UpDown size={13}/>{label ?? `${amount > 0 ? "+" : ""}${amount}`}</span> : <span className="delta neutral">{label ?? "Stable"}</span>;
}

export function MetricCard({ icon, label, value, unit, detail, tone, values }: { icon: LucideIcon; label: string; value: string | number; unit?: string; detail: ReactNode; tone: string; values?: number[] }) {
  return <section className="metric-card panel"><div className="metric-label"><IconTile icon={icon} tone={tone}/><span>{label}</span></div>
    <div className="metric-value">{value}{unit && <small>{unit}</small>}</div><div className="metric-detail">{detail}</div>
    {values && values.length > 0 && <Sparkline values={values} tone={tone}/>}
  </section>;
}

export function EmptyState({ title, text, icon: Icon = Crosshair }: { title: string; text: string; icon?: LucideIcon }) {
  return <div className="empty-state"><IconTile icon={Icon}/><strong>{title}</strong><p>{text}</p></div>;
}

export function Modal({ title, subtitle, onClose, children, wide = false }: { title: string; subtitle?: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null); const id = useId();
  useEffect(() => { const dialog = ref.current; if (dialog && !dialog.open) dialog.showModal(); }, []);
  return <dialog ref={ref} className={`orbit-modal ${wide ? "wide" : ""}`} aria-labelledby={id} onCancel={e => { e.preventDefault(); onClose(); }} onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
    <div className="modal-content"><div className="modal-heading"><div><h2 id={id}>{title}</h2>{subtitle && <p>{subtitle}</p>}</div>
      <button type="button" className="icon-btn" onClick={onClose} aria-label="Close dialog"><X size={18}/></button></div>{children}</div>
  </dialog>;
}

export function Note({ children, positive = false }: { children: ReactNode; positive?: boolean }) {
  const Icon = positive ? Check : CircleHelp;
  return <div className={`note ${positive ? "note-positive" : ""}`}><Icon size={17}/><div>{children}</div></div>;
}
