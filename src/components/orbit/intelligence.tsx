"use client";

import Link from "next/link";
import { Activity, Anchor, ArrowRight, Bookmark, Check, ChevronDown, ChevronRight, Download, FlaskConical, GitFork, Network, Radar, Route, Search, Ship, TriangleAlert } from "lucide-react";
import { useMemo, useState } from "react";
import { CORRIDORS, portName, shortestPath } from "@/orbit/network";
import type { RiskEvent } from "@/orbit/replay";
import { formatDate, hours, sectionLink, signedHours, utcTime, VESSEL_TYPES } from "@/orbit/shared";
import type { WorkspacePayload } from "@/orbit/workspace";
import { ForecastChart } from "./forecast-chart";
import { NetworkMap } from "./network-map";
import { riskIcon } from "./overview";
import { ActionLink, EmptyState, IconTile, Note, PageHeading, PanelHead, Pill, RiskBadge, TextLink } from "./ui";

export function VesselIntelligence({ data, focus, watched, onWatch, busy }: { data: WorkspacePayload; focus?: string; watched: string[]; onWatch: (id: string) => void; busy: string | null }) {
  const initial = data.vessels.find(v => v.id === focus) ?? data.vessels[0];
  const [selected, setSelected] = useState(initial.id);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const vessel = data.vessels.find(v => v.id === selected) ?? initial;
  const matches = data.vessels.filter(v => (filter === "all" || filter === "risk" && v.risk !== "normal" || filter === "watch" && watched.includes(v.id)) && `${v.name} ${v.id} ${v.from} ${v.to} ${portName(v.from)} ${portName(v.to)}`.toLowerCase().includes(search.trim().toLowerCase()));
  const isWatched = watched.includes(vessel.id);
  const magnitude = Math.max(1, ...vessel.eta.drivers.map(d => Math.abs(d.delta)));
  return <div className="detail-page">
    <PageHeading kicker="ENGINE 01 · ETA INTELLIGENCE" title="Vessel Intelligence" description="Investigate point-in-time vessel conditions, predicted arrivals, and the factors behind each ETA."><a className="outline-btn" href={`/api/replay?export=vessels&snapshot=${data.snapshot}`}><Download size={15}/> Export CSV</a></PageHeading>
    <div className="detail-grid">
      <section className="panel detail-list">
        <PanelHead title="Replay fleet" subtitle={`${data.vessels.length} active vessels`}><Pill>{matches.length}</Pill></PanelHead>
        <div className="list-filters"><label className="search-control"><Search size={16}/><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search vessels or ports" aria-label="Search vessels or ports"/></label>
          <label className="field-select"><span className="sr-only">Vessel filter</span><select value={filter} onChange={e => setFilter(e.target.value)}><option value="all">All vessels</option><option value="risk">At-risk arrivals</option><option value="watch">Watched vessels</option></select><ChevronDown size={15}/></label></div>
        <div className="entity-list">{matches.length > 0 ? matches.map(v => <button type="button" className={`entity-button ${v.id === vessel.id ? "selected" : ""}`} key={v.id} onClick={() => setSelected(v.id)} aria-pressed={v.id === vessel.id}>
          <IconTile icon={Ship} tone={v.id === vessel.id ? "cyan" : "blue"}/><span><b>{v.name}</b><small>{v.id} · {v.to}</small></span>{watched.includes(v.id) ? <Bookmark className="entity-mark" size={15} fill="currentColor"/> : <i className={`map-dot ${v.risk}`}/>}</button>) : <EmptyState title="No matching vessels" text="Try a different query or switch the fleet filter." icon={Search}/>}</div>
      </section>
      <div className="detail-stack">
        <section className="panel entity-hero">
          <div className="entity-hero-head"><IconTile icon={Ship} tone="cyan"/><div><div className="tiny-label">{vessel.id} / {VESSEL_TYPES[vessel.type]}</div><h2>{vessel.name}</h2><p>{portName(vessel.from)} <ArrowRight size={13}/> {portName(vessel.to)} <span className="dim">· next call</span></p></div>
            <div className="entity-hero-actions"><RiskBadge risk={vessel.risk} label={vessel.risk === "normal" ? "On track" : undefined}/><button type="button" className={`outline-btn ${isWatched ? "is-watched" : ""}`} disabled={busy === vessel.id} onClick={() => onWatch(vessel.id)} aria-pressed={isWatched}><Bookmark size={15} fill={isWatched ? "currentColor" : "none"}/>{isWatched ? "Watching" : "Watch vessel"}</button></div></div>
          <div className="detail-stats">
            <div><span>Predicted arrival</span><strong>{utcTime(vessel.etaAt)} <small>UTC</small></strong><small>{formatDate(vessel.etaAt)} · {hours(vessel.eta.hours)} remaining</small></div>
            <div><span>80% prediction interval</span><strong>{vessel.eta.lower.toFixed(1)}–{vessel.eta.upper.toFixed(1)} <small>h</small></strong><small>Calibrated on synthetic voyages</small></div>
            <div><span>Schedule offset</span><strong className={`delay-${vessel.risk}`}>{signedHours(vessel.delay)}</strong><small>{hours(vessel.schedule)} scheduled remaining</small></div>
          </div>
        </section>
        <div className="split-panels">
          <section className="panel explanation-panel"><PanelHead title="Why this ETA?" subtitle="Model sensitivity to observed conditions" icon={Activity}/><div className="explain-list">
            {vessel.eta.drivers.map(d => <div className="driver" key={d.label}><div><b>{d.label}</b><span className={d.delta > 0 ? "driver-positive" : d.delta < 0 ? "driver-negative" : "dim"}>{signedHours(d.delta)}</span></div><div className="driver-track"><i className={d.delta >= 0 ? "driver-bar-risk" : "driver-bar-good"} style={{ width: `${Math.max(2, Math.abs(d.delta) / magnitude * 100)}%` }}/></div><small>{d.value}</small></div>)}
          </div><div className="note-inset"><Note>Each effect replaces one feature group with a reference. Effects are not additive or causal.</Note></div></section>
          <section className="panel observation-panel"><PanelHead title="Checkpoint observations" subtitle={`${formatDate(data.snapshot, false)} · ${utcTime(data.timestamp)} UTC`} icon={Radar}/><dl className="keyvalues"><div><dt>Speed over ground</dt><dd>{vessel.speed.toFixed(1)} kn</dd></div><div><dt>Recent mean speed</dt><dd>{vessel.recentSpeed.toFixed(1)} kn</dd></div><div><dt>Distance remaining</dt><dd>{vessel.distance} nm</dd></div><div><dt>Reported idle time</dt><dd>{hours(vessel.idle)}</dd></div><div><dt>Isolation score</dt><dd>{vessel.anomaly.score.toFixed(3)}</dd></div><div><dt>Planned port itinerary</dt><dd>{vessel.path.join(" → ")}</dd></div></dl><div className="panel-footer"><TextLink href={sectionLink("ports", data.snapshot, vessel.to)}>Inspect destination port</TextLink></div></section>
        </div>
        <NetworkMap key={vessel.id} ports={data.ports} vessels={[vessel]} snapshot={data.snapshot} highlight={vessel.to} track={vessel} title="Replay trajectory" subtitle="Synthetic approach trace · approximate corridor"/>
      </div>
    </div>
  </div>;
}

export function PortIntelligence({ data, focus }: { data: WorkspacePayload; focus?: string }) {
  const [selected, setSelected] = useState(data.ports.some(p => p.code === focus) ? focus! : "SGSIN");
  const [query, search] = useState("");
  const [horizon, setHorizon] = useState(24);
  const port = data.ports.find(p => p.code === selected)!;
  const fc = port.forecast.find(f => f.horizon === horizon)!;
  const options = [...data.ports].sort((a, b) => b.load - a.load).filter(p => `${p.name} ${p.code} ${p.region}`.toLowerCase().includes(query.toLowerCase().trim()));
  return <div className="detail-page">
    <PageHeading kicker="ENGINE 02 · CONGESTION FORECASTING" title="Port Intelligence" description="Track congestion at major gateways and compare 6, 12, 24, and 48-hour outlooks."><ActionLink href={sectionLink("simulation", data.snapshot, port.code)} icon={FlaskConical}>Simulate disruption</ActionLink></PageHeading>
    <div className="detail-grid"><section className="panel detail-list"><PanelHead title="Port directory" subtitle="Ranked by observed load"><Pill>{data.ports.length} ports</Pill></PanelHead>
      <div className="list-filters"><label className="search-control"><Search size={16}/><input value={query} onChange={e => search(e.target.value)} placeholder="Search ports" aria-label="Search ports"/></label></div>
      <div className="entity-list port-entities">{options.length ? options.map(p => <button type="button" key={p.code} className={`entity-button ${port.code === p.code ? "selected" : ""}`} aria-pressed={port.code === p.code} onClick={() => setSelected(p.code)}><IconTile icon={Anchor} tone={p.risk === "high" ? "red" : p.risk === "elevated" ? "amber" : "cyan"}/><span><b>{p.name}</b><small>{p.code} · {p.region}</small></span><small className={`entity-percentage delay-${p.risk}`}>{Math.round(p.load * 100)}%</small></button>) : <EmptyState title="No matching ports" text="Search by name, code, or region." icon={Anchor}/>}</div>
    </section><div className="detail-stack"><section className="panel entity-hero"><div className="entity-hero-head"><IconTile icon={Anchor} tone="cyan"/><div><div className="tiny-label">{port.code} / {port.country}</div><h2>{port.name}</h2><p>{port.region} maritime gateway</p></div><div className="entity-hero-actions"><RiskBadge risk={port.risk}/><a className="outline-btn" href={`/api/replay?export=ports&snapshot=${data.snapshot}`}><Download size={15}/> Export forecasts</a></div></div>
      <div className="detail-stats"><div><span>Observed port load</span><strong>{Math.round(port.load * 100)}<small>%</small></strong><small>{port.change >= 0 ? "+" : "−"}{Math.round(Math.abs(port.change) * 100)} pts vs. 24 h ago</small></div><div><span>Estimated queue wait</span><strong>{hours(port.wait)}</strong><small>Replay queue proxy</small></div><div><span>Vessels approaching</span><strong>{port.approaching}</strong><small>{port.anchored} at anchorage in the synthetic series</small></div></div></section>
      <section className="panel forecast-panel"><PanelHead title="Congestion outlook" subtitle="Gradient-boosted forecasts with calibrated 80% intervals"><div className="segmented" aria-label="Forecast horizon">{port.forecast.map(f => <button key={f.horizon} className={horizon === f.horizon ? "selected" : ""} aria-pressed={horizon === f.horizon} onClick={() => setHorizon(f.horizon)} type="button">{f.horizon}h</button>)}</div></PanelHead>
      <div className="forecast-headline"><strong>{Math.round(fc.load * 100)}%</strong><span>Forecast at +{horizon} h<small>{Math.round(fc.lower * 100)}–{Math.round(fc.upper * 100)}% prediction interval</small></span></div>
      <div className="forecast-figure"><div className="chart-legend"><span><i/> Observed</span><span><i/> Forecast</span><span><i/> 80% interval</span></div><ForecastChart port={port} selected={horizon}/></div></section>
      <Note>Port load is a synthetic 0–100% congestion index, not an official port capacity or berth guarantee. The graph separates observed replay values from forecasts.</Note>
    </div></div>
  </div>;
}

export function AnomalyCentre({ data, acknowledged, onAlert }: { data: WorkspacePayload; acknowledged: string[]; onAlert: (alert: RiskEvent) => void }) {
  const [filter, setFilter] = useState("all");
  const entries = data.alerts.filter(a => filter === "all" || (filter === "reviewed") === acknowledged.includes(a.id));
  const detected = data.vessels.filter(v => v.anomaly.flagged).sort((a, b) => b.anomaly.score - a.anomaly.score);
  return <div className="detail-page"><PageHeading kicker="ENGINE 03 · MARITIME ANOMALIES" title="Anomaly Centre" description="Review unusual movement signals and investigate the replay evidence behind an alert."/>
    <div className="split-panels anomaly-layout"><section className="panel"><PanelHead title="Operational alerts" subtitle="Snapshot-based risk feed"><div className="segmented" aria-label="Alert filter">{["all", "unreviewed", "reviewed"].map(x => <button key={x} type="button" aria-pressed={filter === x} className={filter === x ? "selected" : ""} onClick={() => setFilter(x)}>{x[0].toUpperCase() + x.slice(1)}</button>)}</div></PanelHead>
      {entries.length ? <div className="alert-entries">{entries.map(a => <button type="button" className="alert-entry" key={a.id} onClick={() => onAlert(a)}><IconTile icon={riskIcon(a.kind)} tone={a.severity === "high" ? "red" : "amber"}/><span><b>{a.title}</b><small>{a.description}</small><small>{utcTime(a.timestamp)} UTC</small></span>{acknowledged.includes(a.id) ? <Pill tone="cyan"><Check size={12}/> Reviewed</Pill> : <RiskBadge risk={a.severity}/>}<ChevronRight size={16}/></button>)}</div> : <EmptyState title="No alerts in this view" text="Change the review filter to see other alerts." icon={Radar}/>}</section>
      <section className="panel anomaly-guide"><PanelHead title="Investigation guide" subtitle="How to interpret an isolation score" icon={Radar}/><div className="guide-body"><div><span>Flagged checkpoints</span><strong>{detected.length}</strong></div><div><span>Review threshold</span><strong>{data.models.anomaly.limit.toFixed(3)}</strong></div><Note>An unusual signal can reflect a legitimate stop, routing decision, or data gap. It is not evidence of wrongdoing or danger.</Note></div></section></div>
    <section className="panel"><PanelHead title="Flagged movement signals" subtitle="Isolation Forest scores, ordered by unusualness"/><div className="table-scroll"><table className="orbit-table"><thead><tr><th>VESSEL</th><th>REVIEW LABEL</th><th>OBSERVED EVIDENCE</th><th>SCORE</th><th>DETAILS</th></tr></thead><tbody>{detected.map(v => <tr key={v.id}><td><Link href={sectionLink("vessels", data.snapshot, v.id)} className="table-entity"><IconTile icon={Ship} tone="blue"/><b>{v.name}</b></Link></td><td>{v.anomaly.type}</td><td>{v.anomaly.evidence}</td><td className="mono delay-elevated">{v.anomaly.score.toFixed(3)}</td><td><TextLink href={sectionLink("vessels", data.snapshot, v.id)}>Investigate</TextLink></td></tr>)}</tbody></table></div>{!detected.length && <EmptyState title="No movement flags" text="No replay observation exceeds the calibrated anomaly threshold."/>}</section>
  </div>;
}

export function NetworkAnalysis({ data }: { data: WorkspacePayload }) {
  const [from, setFrom] = useState("INBOM"); const [to, setTo] = useState("NLRTM");
  const result = useMemo(() => shortestPath(from, to, (edge, next) => edge.hours + (data.ports.find(p => p.code === next)?.wait ?? 0)), [data.ports, from, to]);
  return <div className="detail-page"><PageHeading kicker="ENGINE 04 · NETWORK INTELLIGENCE" title="Network Analysis" description="Explore shipping corridors, critical gateways, and how disruption can propagate through the graph."><ActionLink href={sectionLink("simulation", data.snapshot, to)} primary icon={FlaskConical}>Run simulation</ActionLink></PageHeading>
    <div className="network-layout"><NetworkMap ports={data.ports} vessels={data.vessels} snapshot={data.snapshot} large highlight={to} onPort={setTo}/><section className="panel route-panel"><PanelHead title="Route explorer" subtitle="Lowest modeled transit and queue cost" icon={Route}/>
      <div className="route-form"><label className="field-label">Origin<span className="field-select"><select value={from} onChange={e => setFrom(e.target.value)}>{data.ports.map(p => <option key={p.code} value={p.code}>{p.name}</option>)}</select><ChevronDown size={15}/></span></label>
      <label className="field-label">Destination<span className="field-select"><select value={to} onChange={e => setTo(e.target.value)}>{data.ports.map(p => <option key={p.code} value={p.code}>{p.name}</option>)}</select><ChevronDown size={15}/></span></label>
      {from === to ? <Note>Choose two different ports to compare a route.</Note> : result ? <div className="route-result"><span className="tiny-label">MODELED ROUTE COST</span><strong>{result.hours.toFixed(1)} <small>h</small></strong><ol>{result.path.map(code => <li key={code}><i/>{portName(code)}<small>{code}</small></li>)}</ol></div> : <Note>No route found.</Note>}
      <Note>Approximate corridors use 17 kn plus replay queue costs. This graph is not for navigation.</Note></div></section></div>
    <section className="panel"><PanelHead title="Gateway criticality" subtitle={`${data.ports.length} port nodes · ${CORRIDORS.length} undirected shipping corridors`} icon={Network}/><div className="table-scroll"><table className="orbit-table"><thead><tr><th>PORT</th><th>DIRECT LINKS</th><th>SHORTEST-PATH TRAVERSALS</th><th>OBSERVED LOAD</th><th>RISK</th></tr></thead><tbody>{data.ranks.map(r => { const p = data.ports.find(x => x.code === r.code)!; return <tr key={r.code}><td><Link className="table-entity" href={sectionLink("ports", data.snapshot, p.code)}><IconTile icon={r.traversals > 10 ? GitFork : Anchor} tone="cyan"/><span><b>{p.name}</b><small>{p.code} · {p.region}</small></span></Link></td><td>{r.degree}</td><td>{r.traversals}</td><td>{Math.round(p.load * 100)}%</td><td><RiskBadge risk={p.risk}/></td></tr>; })}</tbody></table></div><div className="note-inset"><Note><TriangleAlert size={14}/> Traversals are counts of intermediate appearances on a shortest base-time path for each unordered origin–destination pair, not observed vessel traffic.</Note></div></section>
  </div>;
}
