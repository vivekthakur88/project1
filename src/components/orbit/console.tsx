"use client";

import { Check, CheckCircle2, Clock3, X } from "lucide-react";
import { useState } from "react";
import type { RiskEvent } from "@/orbit/replay";
import { sectionLink, utcTime, type FlagKind, type SavedRun, type Section } from "@/orbit/shared";
import type { WorkspacePayload } from "@/orbit/workspace";
import { AnomalyCentre, NetworkAnalysis, PortIntelligence, VesselIntelligence } from "./intelligence";
import { DataObservatory, ModelObservatory } from "./observatories";
import { Overview, riskIcon } from "./overview";
import { Shell } from "./shell";
import { SimulationLab } from "./sim-lab";
import { ActionLink, IconTile, Modal, Note, RiskBadge } from "./ui";

export function OrbitConsole({ data, section, focus }: { data: WorkspacePayload; section: Section; focus?: string }) {
  const [watched, setWatched] = useState(data.state.watched);
  const [acknowledged, setAck] = useState(data.state.acknowledged);
  const [runs, setRuns] = useState(data.state.runs);
  const [alert, setAlert] = useState<RiskEvent | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ text: string; success: boolean } | null>(null);
  async function change(kind: FlagKind, itemId: string, value: boolean) {
    setBusy(itemId);
    try {
      const r = await fetch("/api/workspace", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind, itemId, value }) });
      if (!r.ok) throw new Error("Could not save this change. Try again.");
      const setter = kind === "watch" ? setWatched : setAck;
      setter(previous => value ? [...new Set([...previous, itemId])] : previous.filter(i => i !== itemId));
      setNotice({ success: true, text: kind === "watch" ? value ? "Vessel added to watchlist" : "Vessel removed from watchlist" : value ? "Alert marked as reviewed" : "Alert marked as unread" });
    } catch (error) { setNotice({ success: false, text: error instanceof Error ? error.message : "Workspace action failed." }); }
    finally { setBusy(null); }
  }
  function addRun(run: SavedRun) { setRuns(previous => [run, ...previous].slice(0, 10)); }
  return <Shell section={section} snapshot={data.snapshot} timestamp={data.timestamp} alerts={data.alerts} acknowledged={acknowledged} connected={data.storageOk} onAlert={setAlert}>
    {section === "overview" && <Overview data={data} watched={watched} acknowledged={acknowledged} onAlert={setAlert}/>}
    {section === "vessels" && <VesselIntelligence data={data} focus={focus} watched={watched} busy={busy} onWatch={id => void change("watch", id, !watched.includes(id))}/>}
    {section === "ports" && <PortIntelligence data={data} focus={focus}/>}
    {section === "anomalies" && <AnomalyCentre data={data} acknowledged={acknowledged} onAlert={setAlert}/>}
    {section === "network" && <NetworkAnalysis data={data}/>}
    {section === "simulation" && <SimulationLab data={data} focus={focus} runs={runs} onRun={addRun}/>}
    {section === "models" && <ModelObservatory data={data}/>}
    {section === "data" && <DataObservatory data={data}/>}
    {alert && <Modal title="Risk signal" subtitle="Operational evidence from the synthetic replay" onClose={() => setAlert(null)}><div className="alert-modal-body"><div className="alert-modal-title"><IconTile icon={riskIcon(alert.kind)} tone={alert.severity === "high" ? "red" : "amber"}/><div><h3>{alert.title}</h3><p><Clock3 size={13}/> {utcTime(alert.timestamp)} UTC</p></div><RiskBadge risk={alert.severity}/></div><p>{alert.evidence}</p>{alert.kind === "anomaly" && <Note>Unusual movement needs operational context. The score alone is not evidence of danger.</Note>}<div className="modal-actions"><ActionLink href={sectionLink(alert.kind === "port" ? "ports" : "vessels", data.snapshot, alert.target)}>Inspect {alert.kind === "port" ? "port" : "vessel"}</ActionLink><button type="button" className="primary-btn" disabled={busy === alert.id} onClick={() => void change("acknowledged", alert.id, !acknowledged.includes(alert.id))}><Check size={16}/>{acknowledged.includes(alert.id) ? "Mark unread" : "Acknowledge alert"}</button></div></div></Modal>}
    {notice && <div className={`toast ${notice.success ? "" : "toast-error"}`} role="status"><CheckCircle2 size={17}/>{notice.text}<button type="button" aria-label="Dismiss notification" onClick={() => setNotice(null)}><X size={16}/></button></div>}
  </Shell>;
}
