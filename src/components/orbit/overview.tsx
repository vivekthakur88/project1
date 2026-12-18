"use client";

import Link from "next/link";
import { Activity, Anchor, ArrowRight, ChevronDown, ChevronRight, FlaskConical, Radar, Ship, Timer, TriangleAlert } from "lucide-react";
import { useState } from "react";
import type { RiskEvent } from "@/orbit/replay";
import { sectionLink, signedHours, utcTime, VESSEL_TYPES } from "@/orbit/shared";
import type { WorkspacePayload } from "@/orbit/workspace";
import { ForecastChart } from "./forecast-chart";
import { NetworkMap } from "./network-map";
import { ActionLink, Delta, IconTile, MetricCard, PageHeading, PanelHead, Pill, RiskBadge, TextLink } from "./ui";

export function riskIcon(kind: RiskEvent["kind"]) { return kind === "port" ? Anchor : kind === "eta" ? Timer : Radar; }

export function Overview({ data, watched, acknowledged, onAlert }: { data: WorkspacePayload; watched: string[]; acknowledged: string[]; onAlert: (a: RiskEvent) => void }) {
  const [portCode, selectPort] = useState("SGSIN");
  const now = data.stats; const prior = data.history[data.history.length - 2];
  const benchmark = data.models.eta.metrics.find(x => x.name === "Route median")!;
  const reduction = Math.round((benchmark.mae - now.forecastMaes) / benchmark.mae * 100);
  const unread = data.alerts.filter(a => !acknowledged.includes(a.id)).length;
  const loadDelta = prior ? Math.round((now.load - prior.load) * 100) : 0;
  const outlook = data.ports.find(p => p.code === portCode) ?? data.ports[0];
  const priority = [...data.vessels].sort((a, b) => Number(watched.includes(b.id)) - Number(watched.includes(a.id)) || Number(b.id === "ORB-1042") - Number(a.id === "ORB-1042") || b.delay - a.delay).slice(0, 4);
  return <div className="dashboard">
    <PageHeading kicker="PREDICTIVE OPERATIONS" title="Maritime Overview" description="Predictive visibility into vessel movements, port conditions, and network risk.">
      <ActionLink href={sectionLink("simulation", data.snapshot)} primary icon={FlaskConical}>Run simulation <ArrowRight size={15} className="btn-arrow"/></ActionLink>
    </PageHeading>
    <div className="metrics-grid">
      <MetricCard icon={Ship} label="Active Vessels" value={now.active} tone="cyan" values={data.history.map(x => x.active)} detail={<>{prior ? <><Delta amount={now.active - prior.active} reverse/> <span>vs. prior replay</span></> : <span>Vessels in snapshot</span>}</>}/>
      <MetricCard icon={TriangleAlert} label="At-Risk Arrivals" value={now.risk} tone="amber" values={data.history.map(x => x.risk)} detail={<>{prior ? <><Delta amount={now.risk - prior.risk}/> <span>vs. prior replay</span></> : <span>5+ h predicted delay</span>}</>}/>
      <MetricCard icon={Anchor} label="Avg. Port Load" value={`${Math.round(now.load * 100)}`} unit="%" tone="blue" values={data.history.map(x => x.load)} detail={<>{prior ? <><Delta amount={loadDelta} label={loadDelta === 0 ? "Stable" : `${loadDelta > 0 ? "+" : "−"}${Math.abs(loadDelta)} ${Math.abs(loadDelta) === 1 ? "pt" : "pts"}`}/> <span>across {data.ports.length} ports</span></> : <span>Across {data.ports.length} ports</span>}</>}/>
      <MetricCard icon={Activity} label="ETA Model MAE" value={now.forecastMaes.toFixed(1)} unit="h" tone="violet" values={data.models.eta.slices.map(s => s.mae)} detail={<><Delta amount={-reduction} label={`−${reduction}%`}/> <span>vs. route baseline</span></>}/>
    </div>
    <div className="overview-grid overview-primary">
      <NetworkMap ports={data.ports} vessels={data.vessels} snapshot={data.snapshot}/>
      <section className="panel risk-panel">
        <PanelHead title="Risk Feed" subtitle="Operational signals in this replay"><Pill tone={unread ? "red" : "muted"}><i className={`map-dot ${unread ? "high" : "normal"}`}/>{unread ? `${unread} ACTIVE` : "REVIEWED"}</Pill></PanelHead>
        <div className="risk-list">{data.alerts.map(alert => <button key={alert.id} type="button" className={`risk-row ${acknowledged.includes(alert.id) ? "risk-reviewed" : ""}`} onClick={() => onAlert(alert)}>
          <IconTile icon={riskIcon(alert.kind)} tone={alert.kind === "anomaly" ? "violet" : alert.severity === "high" ? "red" : "amber"}/>
          <span className="risk-content"><span className="risk-title">{alert.title}</span><span className="risk-description">{alert.description}</span><span className="risk-tags"><RiskBadge risk={alert.severity} label={alert.severity === "high" ? "High" : alert.severity === "elevated" ? "Elevated" : "Normal"}/><span>{alert.kind === "port" ? "Port forecast" : alert.kind === "eta" ? "ETA intelligence" : "Anomaly detection"}</span></span></span>
          <span className="risk-time" title={`${utcTime(alert.timestamp)} UTC`}>{alert.minutes < 60 ? `${alert.minutes}m` : "1h"}</span>
        </button>)}</div>
        <div className="risk-footer"><TextLink href={sectionLink("anomalies", data.snapshot)}>Open anomaly centre</TextLink></div>
      </section>
    </div>
    <div className="overview-grid overview-secondary">
      <section className="panel watch-panel">
        <PanelHead title="Vessel Watchlist" subtitle="Priority arrivals to monitor"><TextLink href={sectionLink("vessels", data.snapshot)}>View all vessels</TextLink></PanelHead>
        <div className="table-scroll"><table className="orbit-table watch-table"><thead><tr><th>VESSEL</th><th>ROUTE</th><th>ETA OFFSET</th><th>RISK</th><th><span className="sr-only">Details</span></th></tr></thead>
          <tbody>{priority.map(v => <tr key={v.id}>
            <td><Link className="table-entity" href={sectionLink("vessels", data.snapshot, v.id)}><IconTile icon={Ship} tone="blue"/><span><b>{v.name}</b><small>{VESSEL_TYPES[v.type]} · {v.id}</small></span></Link></td>
            <td><span className="route-code">{v.from}<ArrowRight size={12}/>{v.to}</span></td>
            <td className={`mono delay-${v.risk}`}>{signedHours(v.delay)}</td><td><RiskBadge risk={v.risk}/></td>
            <td><Link href={sectionLink("vessels", data.snapshot, v.id)} aria-label={`View ${v.name}`} className="table-chevron"><ChevronRight size={16}/></Link></td>
          </tr>)}</tbody>
        </table></div>
      </section>
      <section className="panel outlook-panel">
        <PanelHead title="Port Load Outlook" subtitle="48-hour congestion forecast"><label className="compact-select"><span className="sr-only">Forecast port</span><select value={portCode} onChange={e => selectPort(e.target.value)}>{data.ports.filter(p => ["SGSIN", "NLRTM", "CNSHA", "EGSUZ"].includes(p.code)).map(p => <option value={p.code} key={p.code}>{p.name}</option>)}</select><ChevronDown size={12}/></label></PanelHead>
        <div className="outlook-body"><div className="chart-legend"><span><i/> Observed</span><span><i/> Forecast</span><span><i/> 80% interval</span></div><ForecastChart port={outlook} compact/></div>
        <div className="panel-footer"><TextLink href={sectionLink("ports", data.snapshot, outlook.code)}>View port forecast</TextLink></div>
      </section>
    </div>
    <footer className="dashboard-footer"><span><i/> Synthetic maritime replay · not live vessel telemetry</span><span>Checkpoint {utcTime(data.timestamp)} UTC</span></footer>
  </div>;
}
