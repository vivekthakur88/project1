"use client";

import { Anchor, ChevronDown, Globe2, Layers3, Maximize2, Minus, Plus, RotateCcw, X } from "lucide-react";
import { useId, useRef, useState, type PointerEvent } from "react";
import { CORRIDORS, type Coord } from "@/orbit/network";
import type { PortState, Vessel } from "@/orbit/replay";
import { sectionLink, type Snapshot } from "@/orbit/shared";
import { Modal, PanelHead, RiskBadge, TextLink } from "./ui";

const W = 1000; const H = 420;
const project = ([lng, lat]: Coord): Coord => [(lng + 180) * W / 360, (80 - lat) * H / 141];
const colors = { normal: "#43dcc6", elevated: "#f5b75f", high: "#ff6e84" };
const lineAt = (cord: Coord) => `${cord[0].toFixed(1)},${cord[1].toFixed(1)}`;
function routePath(pts: Coord[]) {
  const xy = pts.map(project);
  if (xy.length < 3) return `M${xy.map(lineAt).join("L")}`;
  const last = xy[xy.length - 1];
  return `M${lineAt(xy[0])} ` + xy.slice(1, -1).map((p, i) => `Q${lineAt(p)} ${lineAt([(p[0] + xy[i+2][0]) / 2, (p[1] + xy[i+2][1]) / 2])}`).join(" ") + ` L${lineAt(last)}`;
}
const lines = CORRIDORS.map(e => ({ ...e, d: routePath(e.points) }));
const waterLabels: [string, Coord][] = [["N O R T H   A T L A N T I C", [-45, 23]], ["S O U T H   A T L A N T I C", [-13, -29]], ["I N D I A N   O C E A N", [76, -23]], ["P A C I F I C   O C E A N", [-134, -6]], ["P A C I F I C   O C E A N", [159, 5]]];
type MapProps = { ports: PortState[]; vessels: Vessel[]; snapshot: Snapshot; title?: string; subtitle?: string; large?: boolean; highlight?: string; track?: Vessel; onPort?: (code: string) => void; expanded?: boolean };

export function NetworkMap({ ports, vessels, snapshot, title = "Maritime Network", subtitle = "Shipping corridors and port conditions · synthetic replay", large = false, highlight, track, onPort, expanded = false }: MapProps) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const startZoom = track ? 2.2 : 1;
  const startPan: Coord = track ? project(track.position).map((v, i) => ((i === 0 ? W : H) / 2 - v) * startZoom) as Coord : [0, 0];
  const [zoom, setZoom] = useState(startZoom);
  const [pan, setPan] = useState<Coord>(startPan);
  const [chosen, setChosen] = useState<string | null>(null);
  const [layers, showLayers] = useState(false);
  const [expand, setExpand] = useState(false);
  const [opts, setOpts] = useState({ routes: true, vessels: true, labels: true });
  const drag = useRef<{ x: number; y: number; prev: Coord; unit: number } | null>(null);
  const active = ports.find(p => p.code === (chosen ?? highlight));
  function resize(diff: number) {
    const next = Math.min(3.5, Math.max(1, Number((zoom + diff).toFixed(2))));
    setPan(([x, y]) => [x * next / zoom, y * next / zoom]);
    setZoom(next);
  }
  function reset() { setZoom(startZoom); setPan(startPan); setChosen(null); }
  function start(e: PointerEvent<SVGSVGElement>) {
    if (e.button !== 0 || (e.target as Element).closest("[data-port]")) return;
    const rect = e.currentTarget.getBoundingClientRect();
    drag.current = { x: e.clientX, y: e.clientY, prev: pan, unit: 1 / Math.max(rect.width / W, rect.height / H) };
    e.currentTarget.setPointerCapture(e.pointerId);
  }
  function move(e: PointerEvent<SVGSVGElement>) {
    if (!drag.current) return;
    const { x, y, prev, unit } = drag.current;
    setPan([Math.max(-W * .55 * zoom, Math.min(W * .55 * zoom, prev[0] + (e.clientX - x) * unit)),
      Math.max(-H * .6 * zoom, Math.min(H * .6 * zoom, prev[1] + (e.clientY - y) * unit))]);
  }
  const mapVessels = vessels.filter((v, i) => i % Math.max(4, Math.floor(vessels.length / 22)) === 0 || v.id === track?.id);
  return <section className={`panel map-panel ${large ? "map-large" : ""} ${track ? "map-track" : ""}`}>
    <PanelHead title={title} subtitle={subtitle}>
      <div className="popover-wrap">
        <button type="button" className="outline-btn map-layers" onClick={() => showLayers(!layers)} aria-expanded={layers}><Layers3 size={15}/> Layers <ChevronDown size={12}/></button>
        {layers && <div className="popover layer-menu"><div className="popover-caption">Map layers</div>{([['routes', 'Shipping corridors'], ['vessels', 'Vessel positions'], ['labels', 'Map labels']] as const).map(([k, text]) =>
          <label key={k}><input type="checkbox" checked={opts[k]} onChange={() => setOpts(s => ({ ...s, [k]: !s[k] }))}/> {text}</label>)}<button className="quiet-btn" onClick={() => showLayers(false)}>Done</button></div>}
      </div>
      {!expanded && <button className="icon-btn framed" type="button" title="Expand network map" aria-label="Expand network map" onClick={() => setExpand(true)}><Maximize2 size={15}/></button>}
    </PanelHead>
    <div className="map-canvas">
      <svg className="map-svg" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid slice" role="group" aria-label="World map of replay shipping routes and port risk" onPointerDown={start} onPointerMove={move} onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }}>
        <defs>
          <pattern id={`${uid}grid`} width="42" height="42" patternUnits="userSpaceOnUse"><path d="M42 0H0V42" fill="none" stroke="#6688a4" strokeWidth=".65" opacity=".13"/><circle cx="0" cy="0" r="1" fill="#7496ae" opacity=".22"/></pattern>
          <radialGradient id={`${uid}sea`} cx="56%" cy="48%" r="63%"><stop stopColor="#10283a"/><stop offset=".52" stopColor="#101f30"/><stop offset="1" stopColor="#0a1424"/></radialGradient>
        </defs>
        <rect width={W} height={H} fill={`url(#${uid}sea)`}/><rect width={W} height={H} fill={`url(#${uid}grid)`}/>
        <g transform={`translate(${pan[0]} ${pan[1]}) translate(500 210) scale(${zoom}) translate(-500 -210)`}>
          <image href="/maps/world.svg" width={W} height={H} x="0" y="0" pointerEvents="none"/>
          {opts.labels && waterLabels.map(([name, coord], i) => { const [x, y] = project(coord); return <text key={i} x={x} y={y} className="water-label" textAnchor="middle">{name}</text>; })}
          {opts.routes && lines.map(e => {
            const accent = active?.code === e.from || active?.code === e.to;
            return <g key={e.id} fill="none" stroke={accent ? "#62f4db" : "#3cccb8"} opacity={accent ? .96 : .34 + e.traffic * .39} strokeWidth={accent ? 1.55 : 1.1} strokeDasharray={accent ? "5.5 3.5" : "3.6 4.5"} strokeLinecap="round">
              <path d={e.d}/>{e.points.some(p => Math.abs(p[0]) > 180) && <path d={e.d} transform="translate(1000 0)"/>}
            </g>;
          })}
          {opts.vessels && mapVessels.map(v => { const [x, y] = project(v.position); return <path key={v.id} d="M0 -3.2L2.1 2.4L0 1.25L-2.1 2.4Z" transform={`translate(${(x + 2).toFixed(1)} ${(y - 2).toFixed(1)}) rotate(52)`} fill={v.risk === "high" ? "#e6a272" : "#8af6e0"} opacity={v.id === track?.id ? 1 : .56}/>; })}
          {track && <g><path d={`M${track.trail.map(p => lineAt(project(p))).join("L")}`} fill="none" stroke="#a9a2ff" strokeWidth="2.3"/><circle cx={project(track.position)[0]} cy={project(track.position)[1]} r="5" fill="#b3a9ff" stroke="#10162a" strokeWidth="1.7"/></g>}
          {ports.map(p => {
            const [x, y] = project(p.position); const selected = p.code === active?.code;
            const key = p.code;
            const [dx, dy] = p.label;
            const textWidth = p.name.length * 6.6 + 3;
            const left = opts.labels ? Math.min(-12, dx - (dx < 0 ? textWidth : 3)) : -12;
            const right = opts.labels ? Math.max(12, dx + (dx > 0 ? textWidth : 3)) : 12;
            const top = opts.labels ? Math.min(-12, dy - 12) : -12;
            const bottom = opts.labels ? Math.max(12, dy + 5) : 12;
            const toggle = () => { setChosen(c => c === key ? null : key); onPort?.(key); };
            return <g key={key} className="map-port" data-port={key} transform={`translate(${x.toFixed(1)} ${y.toFixed(1)})`} role="button" tabIndex={0} aria-pressed={selected} aria-label={`${p.name} port, ${p.risk} risk`} onClick={toggle} onKeyDown={e => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); toggle(); } }}>
              <rect x={left} y={top} width={right - left} height={bottom - top} fill="transparent" pointerEvents="all"/>
              <circle r={selected ? 11 : 9} fill={colors[p.risk]} fillOpacity={p.risk === "high" ? .16 : .10}/>
              <circle r={selected ? 7.2 : 6.3} fill="none" stroke={colors[p.risk]} strokeOpacity={p.risk === "high" ? .6 : .37} strokeWidth=".8" className="port-ring"/>
              <circle r={selected ? 4.2 : 3.45} fill={colors[p.risk]} stroke="#0a1425" strokeWidth=".8"/>
              {opts.labels && <text x={p.label[0]} y={p.label[1]} className={selected ? "selected-map-label" : "map-label"} textAnchor={p.label[0] < 0 ? "end" : "start"}>{p.name}</text>}
            </g>;
          })}
        </g>
      </svg>
      <div className="map-stamp"><Globe2 size={13}/><span>GLOBAL VIEW</span></div>
      <div className="map-controls"><button type="button" title="Zoom in" aria-label="Zoom in" onClick={() => resize(.4)} disabled={zoom >= 3.5}><Plus size={16}/></button><button type="button" title="Zoom out" aria-label="Zoom out" onClick={() => resize(-.4)} disabled={zoom <= 1}><Minus size={16}/></button><button type="button" title="Reset map view" aria-label="Reset map view" onClick={reset}><RotateCcw size={13}/></button></div>
      {chosen && active && <div className="map-detail"><div className="map-detail-title"><Anchor size={15}/><strong>{active.name}</strong><button type="button" aria-label="Close port detail" onClick={() => setChosen(null)}><X size={14}/></button></div><RiskBadge risk={active.risk}/><span className="map-detail-data">{Math.round(active.load * 100)}% load · {active.wait.toFixed(1)} h queue</span><TextLink href={sectionLink("ports", snapshot, active.code)}>Port intelligence</TextLink></div>}
    </div>
    <div className="map-foot"><div className="map-legend"><span><i className="map-dot normal"/> Normal</span><span><i className="map-dot elevated"/> Elevated</span><span><i className="map-dot high"/> High risk</span><span><i className="route-key"/> Shipping lane</span></div><span className="map-credit">Natural Earth</span></div>
    {expand && <Modal title="Global network view" subtitle="Drag to pan, or select a port to inspect replay conditions." wide onClose={() => setExpand(false)}><NetworkMap {...{ ports, vessels, snapshot, title, subtitle, highlight, track, onPort }} large expanded/></Modal>}
  </section>;
}
