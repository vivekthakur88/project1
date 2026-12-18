"use client";

import { useId } from "react";
import type { PortState } from "@/orbit/replay";

export function ForecastChart({ port, compact = false, selected = 24 }: { port: PortState; compact?: boolean; selected?: number }) {
  const id = useId();
  const w = compact ? 306 : 650;
  const h = compact ? 124 : 231;
  const left = compact ? 29 : 43; const right = w - 12; const top = 14; const bottom = h - 25;
  const actual = port.history.filter(p => p.offset >= -24);
  const forward = [{ horizon: 0, load: port.load, lower: port.load, upper: port.load }, ...port.forecast];
  const lo = Math.max(0, Math.floor(Math.min(...actual.map(a => a.load), ...forward.map(a => a.lower)) * 10) / 10 - .05);
  const hi = Math.min(1, Math.ceil(Math.max(...actual.map(a => a.load), ...forward.map(a => a.upper)) * 10) / 10 + .05);
  const x = (t: number) => left + (t + 24) * (right - left) / 72;
  const y = (v: number) => bottom - (v - lo) * (bottom - top) / (hi - lo);
  const pt = (t: number, v: number) => `${x(t).toFixed(2)},${y(v).toFixed(2)}`;
  const a = actual.map(p => pt(p.offset, p.load)).join("L");
  const b = forward.map(p => pt(p.horizon, p.load)).join("L");
  const band = forward.map(p => pt(p.horizon, p.upper)).concat([...forward].reverse().map(p => pt(p.horizon, p.lower))).join("L");
  const ticks = compact ? [-24, 0, 24, 48] : [-24, -12, 0, 6, 12, 24, 48];
  const selectedPoint = forward.find(p => p.horizon === selected);
  return <svg className={`forecast-svg ${compact ? "forecast-compact" : ""}`} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={`Observed load and 48-hour forecast for ${port.name}, including an 80% prediction interval`}>
    <defs><linearGradient id={id} x1="0" y1="1" x2="0" y2="0"><stop stopColor="#8d83ff" stopOpacity=".06"/><stop offset="1" stopColor="#9c8dff" stopOpacity=".31"/></linearGradient></defs>
    {[0, .333, .666, 1].map((t, i) => { const val = lo + t * (hi - lo); const at = y(val); return <g key={i}><line x1={left} x2={right} y1={at} y2={at} stroke="#273449" strokeWidth=".8" strokeDasharray={i > 0 ? "3 4" : undefined}/><text x={left - 7} y={at + 3.2} textAnchor="end" className="chart-tick">{Math.round(val * 100)}%</text></g>; })}
    <rect x={x(0)} y={top} width={right - x(0)} height={bottom - top} fill="#8367ff" opacity=".025"/>
    <path d={`M${band}Z`} fill={`url(#${id})`}/>
    <line x1={x(0)} x2={x(0)} y1={top} y2={bottom} stroke="#61748f" strokeDasharray="3 3" strokeWidth="1"/>
    <path d={`M${a}`} fill="none" stroke="#46dfc7" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
    <path d={`M${b}`} fill="none" stroke="#a59aff" strokeWidth="2" strokeDasharray="4 4" strokeLinecap="round" strokeLinejoin="round"/>
    {forward.filter((_, i) => i > 0).map(p => <circle key={p.horizon} cx={x(p.horizon)} cy={y(p.load)} r={compact ? 2.35 : 3} fill="#aba0ff" stroke="#131d2c" strokeWidth="1"/>)}
    <circle cx={x(0)} cy={y(port.load)} r="3" fill="#46dfc7" stroke="#131d2c" strokeWidth="1"/>
    {!compact && selectedPoint && <circle cx={x(selectedPoint.horizon)} cy={y(selectedPoint.load)} r="6.5" fill="none" stroke="#b8adff" strokeWidth="1.5" opacity=".8"/>}
    {ticks.map(t => <text key={t} x={x(t)} y={h - 8} textAnchor={t === 48 ? "end" : "middle"} className={t === 0 ? "chart-tick now" : "chart-tick"}>{t === 0 ? "Now" : `${t > 0 ? "+" : "−"}${Math.abs(t)}h`}</text>)}
  </svg>;
}
