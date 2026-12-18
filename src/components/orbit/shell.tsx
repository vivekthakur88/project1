"use client";

import Link from "next/link";
import { Activity, Anchor, Bell, CalendarDays, Check, ChevronDown, ChevronRight, Database, FlaskConical, LayoutDashboard, Menu, Network, Radio, Radar, Ship, X } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { RiskEvent } from "@/orbit/replay";
import { formatDate, sectionLink, SNAPSHOTS, utcTime, type Section, type Snapshot } from "@/orbit/shared";
import { OrbitLogo } from "./ui";

const NAV = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "vessels", label: "Vessel Intelligence", icon: Ship },
  { id: "ports", label: "Port Intelligence", icon: Anchor },
  { id: "anomalies", label: "Anomaly Centre", icon: Radar },
  { id: "network", label: "Network Analysis", icon: Network },
  { id: "simulation", label: "Simulation Lab", icon: FlaskConical },
  { id: "models", label: "Model Observatory", icon: Activity },
  { id: "data", label: "Data Observatory", icon: Database },
] as const;

export function Shell({ section, snapshot, timestamp, alerts, acknowledged, connected, onAlert, children }: {
  section: Section; snapshot: Snapshot; timestamp: string; alerts: RiskEvent[]; acknowledged: string[]; connected: boolean;
  onAlert: (alert: RiskEvent) => void; children: ReactNode;
}) {
  const [drawer, setDrawer] = useState(false);
  const [menu, setMenu] = useState<null | "date" | "alerts" | "profile">(null);
  const menuRoot = useRef<HTMLDivElement>(null);
  const unack = alerts.filter(a => !acknowledged.includes(a.id));
  const label = NAV.find(n => n.id === section)?.label ?? "Overview";
  useEffect(() => {
    function onKey(e: KeyboardEvent) { if (e.key === "Escape") { setDrawer(false); setMenu(null); } }
    function onPointer(e: globalThis.PointerEvent) { if (!menuRoot.current?.contains(e.target as Node)) setMenu(null); }
    document.addEventListener("keydown", onKey); document.addEventListener("pointerdown", onPointer);
    return () => { document.removeEventListener("keydown", onKey); document.removeEventListener("pointerdown", onPointer); };
  }, []);
  function navItem(n: (typeof NAV)[number]) {
    return <Link key={n.id} href={sectionLink(n.id, snapshot)} aria-current={section === n.id ? "page" : undefined} className={`nav-link ${section === n.id ? "active" : ""}`} onClick={() => setDrawer(false)}>
      <n.icon size={17} strokeWidth={1.75} aria-hidden="true"/><span>{n.label}</span>
      {n.id === "anomalies" && unack.length > 0 && <span className="nav-count">{unack.length}</span>}
      {n.id === "simulation" && <i className="nav-lab-dot" aria-hidden="true"/>}
    </Link>;
  }
  return <div className="console-shell">
    <a href="#console-main" className="skip-link">Skip to content</a>
    {drawer && <button type="button" className="drawer-overlay" aria-label="Close navigation" onClick={() => setDrawer(false)}/>}
    <aside className={`sidebar ${drawer ? "drawer-open" : ""}`} aria-label="Workspace navigation">
      <Link href={sectionLink("overview", snapshot)} className="brand" onClick={() => setDrawer(false)}><OrbitLogo/><span><strong>ORBIT <b>AI</b></strong><small>MARITIME INTELLIGENCE</small></span></Link>
      <button type="button" className="icon-btn drawer-close" onClick={() => setDrawer(false)} aria-label="Close navigation"><X size={19}/></button>
      <nav className="nav" aria-label="Main navigation"><div className="nav-heading">WORKSPACE</div>{NAV.slice(0, 6).map(navItem)}<div className="nav-heading nav-heading-second">OBSERVABILITY</div>{NAV.slice(6).map(navItem)}</nav>
      <div className="sidebar-bottom"><Link href={sectionLink("data", snapshot)} className="system-state"><span className={`sys-icon ${connected ? "" : "offline"}`}><Radio size={17} strokeWidth={1.8}/></span><span><b>Replay environment</b><small><i className={connected ? "healthy" : "unhealthy"}/>{connected ? "Workspace connected" : "Storage offline"}</small></span></Link><div className="sidebar-version"><span>ORBIT SYSTEMS</span><span>v1.0</span></div></div>
    </aside>
    <div className="main-shell">
      <header className="topbar"><div className="crumb"><button type="button" className="icon-btn drawer-toggle" onClick={() => setDrawer(true)} aria-label="Open navigation" aria-expanded={drawer}><Menu size={22}/></button><span className="crumb-root">Workspace</span><ChevronRight size={13} className="crumb-sep" aria-hidden="true"/><b>{label}</b></div>
        <div className="toolbar" ref={menuRoot}>
          <div className="replay-pill" title={`Synthetic replay checkpoint · ${utcTime(timestamp)} UTC`}><i/>Replay Mode</div>
          <div className="popover-wrap calendar-wrap"><button type="button" className="outline-btn date-button" onClick={() => setMenu(menu === "date" ? null : "date")} aria-expanded={menu === "date"} aria-label="Select replay date"><CalendarDays size={15}/><span>{formatDate(snapshot)}</span><ChevronDown size={13} className="toolbar-chevron"/></button>
            {menu === "date" && <div className="popover date-menu"><div className="popover-caption">Replay checkpoint <small>09:00 UTC</small></div>{SNAPSHOTS.map(day => <Link key={day} href={sectionLink(section, day)} onClick={() => setMenu(null)} className={day === snapshot ? "selected" : ""}><span>{formatDate(day)}</span>{day === snapshot ? <Check size={15}/> : day === SNAPSHOTS[0] && <small>Latest</small>}</Link>)}</div>}
          </div>
          <span className="toolbar-divider"/>
          <div className="popover-wrap"><button type="button" className="icon-btn notification-btn" onClick={() => setMenu(menu === "alerts" ? null : "alerts")} aria-label={`Notifications (${unack.length} unread)`} aria-expanded={menu === "alerts"}><Bell size={18}/>{unack.length > 0 && <i/>}</button>
            {menu === "alerts" && <div className="popover notify-menu"><div className="popover-caption">Notifications <small>{unack.length} unread</small></div>{alerts.map(a => <button key={a.id} type="button" onClick={() => { setMenu(null); onAlert(a); }}><i className={`map-dot ${acknowledged.includes(a.id) ? "normal" : a.severity}`}/><span><b>{a.title}</b><small>{utcTime(a.timestamp)} UTC</small></span></button>)}<Link className="notify-all" href={sectionLink("anomalies", snapshot)} onClick={() => setMenu(null)}>Open anomaly centre <ChevronRight size={14}/></Link></div>}
          </div>
          <div className="popover-wrap"><button type="button" className="avatar" onClick={() => setMenu(menu === "profile" ? null : "profile")} aria-label="Workspace profile" aria-expanded={menu === "profile"}>OP</button>
            {menu === "profile" && <div className="popover profile-menu"><div className="profile-top"><span className="avatar avatar-static">OP</span><div><b>Orbit Operator</b><small>Shared replay workspace</small></div></div><Link href={sectionLink("models", snapshot)} onClick={() => setMenu(null)}><Activity size={15}/> Model status</Link><Link href={sectionLink("data", snapshot)} onClick={() => setMenu(null)}><Database size={15}/> Dataset provenance</Link></div>}
          </div>
        </div>
      </header>
      <main id="console-main" className="main-content">{children}</main>
    </div>
  </div>;
}
