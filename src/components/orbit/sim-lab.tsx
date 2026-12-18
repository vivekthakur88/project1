"use client";

import Link from "next/link";
import { Anchor, ArrowRight, ChevronDown, FlaskConical, GitFork, History, LoaderCircle, Network, Play, RotateCcw, Timer, Waves } from "lucide-react";
import { useState } from "react";
import { portName } from "@/orbit/network";
import { formatDate, hours, SCENARIOS, sectionLink, signedHours, type SavedRun, type ScenarioKind, type SimInput } from "@/orbit/shared";
import type { SimResult } from "@/orbit/simulation";
import type { WorkspacePayload } from "@/orbit/workspace";
import { IconTile, Note, PageHeading, PanelHead, Pill, TextLink } from "./ui";

export function SimulationLab({ data, focus, runs, onRun }: { data: WorkspacePayload; focus?: string; runs: SavedRun[]; onRun: (run: SavedRun) => void }) {
  const basePort = data.ports.some(p => p.code === focus) ? focus! : "SGSIN";
  const [port, setPort] = useState(basePort);
  const [kind, setKind] = useState<ScenarioKind>("congestion");
  const [intensity, setIntensity] = useState(40);
  const [result, setResult] = useState<SimResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [all, showAll] = useState(false);
  const [issue, setIssue] = useState("");
  const scenario = SCENARIOS[kind];
  async function run(input: SimInput, save = true) {
    setBusy(true); setIssue(""); showAll(false);
    try {
      const response = await fetch("/api/simulations", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...input, save }) });
      const body = await response.json();
      if (!response.ok || !body.result) throw new Error(body.error || "Could not run this scenario.");
      setResult(body.result);
      if (body.run) onRun(body.run);
      if (body.warning) setIssue(body.warning);
    } catch (error) { setIssue(error instanceof Error ? error.message : "Could not run this scenario."); }
    finally { setBusy(false); }
  }
  function reset() { setKind("congestion"); setPort(basePort); setIntensity(40); setResult(null); setIssue(""); }
  function load(saved: SavedRun) { setKind(saved.kind); setPort(saved.port); setIntensity(saved.intensity); void run(saved, false); }
  return <div className="detail-page sim-page">
    <PageHeading kicker="NETWORK STRESS TESTING" title="Simulation Lab" description="Introduce a hypothetical disruption and compare its impact on arrivals, queues, and downstream ports."><Pill tone="violet"><FlaskConical size={14}/> Scenario sandbox</Pill></PageHeading>
    <div className="sim-layout"><div className="detail-stack">
      <section className="panel sim-form-panel"><PanelHead title="Scenario controls" subtitle={`Replay baseline · ${formatDate(data.snapshot)}`} icon={FlaskConical}/>
        <form className="sim-form" onSubmit={e => { e.preventDefault(); void run({ snapshot: data.snapshot, port, kind, intensity }); }}>
          <label className="field-label">Disruption type<span className="field-select"><select value={kind} onChange={e => { const k = e.target.value as ScenarioKind; setKind(k); setIntensity(SCENARIOS[k].initial); }}>{Object.entries(SCENARIOS).map(([id, s]) => <option key={id} value={id}>{s.name}</option>)}</select><ChevronDown size={15}/></span></label><p className="field-help">{scenario.description}</p>
          <label className="field-label">Affected port<span className="field-select"><select value={port} onChange={e => setPort(e.target.value)}>{data.ports.map(p => <option key={p.code} value={p.code}>{p.name} · {p.code}</option>)}</select><ChevronDown size={15}/></span></label>
          <label className="field-label intensity-label"><span>Disruption intensity <b>{intensity}{scenario.unit}</b></span>{kind !== "closure" && <input type="range" min="5" max="70" step="5" value={intensity} onChange={e => setIntensity(Number(e.target.value))} aria-label="Disruption intensity"/>}</label>
          {kind !== "closure" && <div className="range-ends"><span>5%</span><span>70%</span></div>}
          <button className="primary-btn sim-submit" disabled={busy} type="submit">{busy ? <LoaderCircle size={17} className="spin"/> : <Play size={16}/>} {busy ? "Running scenario…" : "Run simulation"}<ArrowRight size={16} className="btn-arrow"/></button>
          <button className="quiet-btn reset-btn" type="button" onClick={reset} disabled={busy}><RotateCcw size={14}/> Reset controls</button>
          {issue && <div className="form-error" role="alert">{issue}</div>}
        </form>
      </section>
      <section className="panel saved-panel"><PanelHead title="Saved runs" subtitle="Most recent workspace scenarios" icon={History}/>{runs.length ? <div className="run-list">{runs.map(r => <button key={r.id} type="button" disabled={busy} onClick={() => load(r)}><IconTile icon={History} tone="violet"/><span><b>{portName(r.port)} · {r.intensity}%</b><small>{SCENARIOS[r.kind].name} · {formatDate(r.snapshot, false)}</small></span><ArrowRight size={15}/></button>)}</div> : <p className="panel-body-text">Run a scenario to save it here.</p>}</section>
    </div><div className="detail-stack">
      <section className="panel sim-result-panel"><PanelHead title="Disruption impact" subtitle={result ? `${SCENARIOS[result.input.kind].name} · ${portName(result.input.port)} · ${formatDate(result.input.snapshot, false)}` : "Compare a scenario against the replay baseline"} icon={Network}>{result && <Pill tone="violet">Hypothetical</Pill>}</PanelHead>
        {result ? <><div className="sim-summary"><div><IconTile icon={Anchor} tone="cyan"/><span>Affected vessels</span><strong>{result.totals.affected}</strong></div><div><IconTile icon={Timer} tone="amber"/><span>Mean modeled shift</span><strong>{signedHours(result.totals.average)}</strong></div><div><IconTile icon={GitFork} tone="violet"/><span>{result.input.kind === "closure" ? "No reachable route" : "Downstream ports"}</span><strong>{result.input.kind === "closure" ? result.totals.blocked : result.totals.downstream}</strong></div></div>
        <div className="scenario-basis"><section><div><i className="map-dot normal"/> Replay observation</div><strong>{Math.round(result.observed.load * 100)}% load</strong><small>{hours(result.observed.wait)} queue proxy · {result.observed.approaching} approaching</small></section><section><div><i className="map-dot forecast"/> Baseline model forecast</div><strong>{Math.round(result.predicted.load * 100)}% load</strong><small>Gradient-boosted forecast at +{result.predicted.horizon} h</small></section><section><div><i className="map-dot elevated"/> Scenario assumption</div><strong>{result.scenario.newWait === null ? "Port closed" : `${hours(result.scenario.newWait)} queue`}</strong><small>{result.input.kind === "weather" ? `${result.input.intensity}% slower on adjacent corridors` : result.scenario.newWait === null ? "Connected links unavailable" : `${signedHours(result.scenario.extraQueue)} queue change`}</small></section></div></> : <div className="sim-empty"><svg aria-hidden="true" width="220" height="134" viewBox="0 0 220 134"><g fill="none" stroke="#4c4774"><ellipse cx="110" cy="65" rx="94" ry="49" strokeDasharray="2 5"/><ellipse cx="110" cy="65" rx="67" ry="35"/><ellipse cx="110" cy="65" rx="42" ry="22" strokeDasharray="3 4"/><path d="M32 91L64 45L110 65L162 39L190 86L110 65L150 109" opacity=".85"/></g><g fill="#9487ed"><circle cx="32" cy="91" r="3"/><circle cx="64" cy="45" r="4"/><circle cx="162" cy="39" r="4"/><circle cx="190" cy="86" r="3"/><circle cx="150" cy="109" r="3"/></g><circle cx="110" cy="65" r="13" fill="#574491" stroke="#ae9dfc"/><circle cx="110" cy="65" r="5" fill="#d3c7ff"/></svg><h3>Ready to model a disruption</h3><p>Select a port, set a scenario, and run the graph stress test to see the potential ripple effects.</p></div>}
      </section>
      {result && <><section className="panel"><PanelHead title="Vessel impact comparison" subtitle="Base ETA is the model output; the scenario column is a rule-based estimate"/><div className="table-scroll"><table className="orbit-table"><thead><tr><th>VESSEL / NEXT CALL</th><th>BASE ETA</th><th>SCENARIO ETA</th><th>ADDED TIME</th></tr></thead><tbody>{(all ? result.impacts : result.impacts.slice(0, 8)).map(v => <tr key={v.id}><td><Link className="table-entity" href={sectionLink("vessels", result.input.snapshot, v.id)}><span><b>{v.name}</b><small>{portName(v.next)}{!v.direct && " · later leg exposure"}</small></span></Link></td><td>{hours(v.baseline)}</td><td>{v.blocked ? <Pill tone="red">Blocked</Pill> : v.simulated !== null ? hours(v.simulated) : "Reroute only"}</td><td className="delay-elevated">{v.blocked ? "—" : signedHours(v.delta)}</td></tr>)}</tbody></table></div>{!result.impacts.length && <p className="panel-body-text">No active voyage in this snapshot crosses the affected corridor.</p>}{result.impacts.length > 8 && <div className="panel-footer"><button type="button" className="quiet-btn" onClick={() => showAll(!all)}>{all ? "Show fewer" : `Show all ${result.impacts.length} vessels`}<ChevronDown size={15}/></button></div>}</section>
      {result.downstream.length > 0 && <section className="panel"><PanelHead title="Downstream propagation" subtitle="Assumed delay retention: 58% per downstream port call" icon={Waves}/><div className="propagation-list">{result.downstream.map(d => <div key={d.code}><IconTile icon={Anchor} tone="violet"/><span><b>{portName(d.code)}</b><small>{d.vessels} itineraries · {d.hops} hop{d.hops === 1 ? "" : "s"} minimum</small></span><strong>{signedHours(d.hours)}</strong></div>)}</div></section>}
      {result.input.kind === "closure" && result.impacts.some(v => v.alternate.length > 0) && <section className="panel"><PanelHead title="Example alternative path" subtitle="Lowest modeled-cost port-to-port option after closure" icon={GitFork}/><div className="alt-path">{result.impacts.find(v => v.alternate.length > 0)?.alternate.map((code, i) => <span key={code}>{i > 0 && <ArrowRight size={15}/>}<b>{portName(code)}</b></span>)}</div></section>}</>}
      <Note>Simulation mixes replay observations, trained predictions, and explicit assumptions. Rule-based delays are not predictions of an actual disruption. {result && <TextLink href={sectionLink("network", result.input.snapshot)}>Inspect network graph</TextLink>}</Note>
    </div></div>
  </div>;
}
