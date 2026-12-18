import { getSnapshot } from "@/orbit/replay";
import { DEFAULT_SNAPSHOT, isSnapshot, VESSEL_TYPES } from "@/orbit/shared";

export const dynamic = "force-dynamic";
const csv = (rows: (string | number)[][]) => rows.map(r => r.map(x => `"${String(x).replaceAll('"', '""')}"`).join(",")).join("\n");

export async function GET(request: Request) {
  const url = new URL(request.url);
  const day = url.searchParams.get("snapshot") ?? DEFAULT_SNAPSHOT;
  if (!isSnapshot(day)) return Response.json({ error: "Unknown replay date." }, { status: 404 });
  const snapshot = getSnapshot(day);
  const kind = url.searchParams.get("export");
  const headers = (type: string, ext: string, item: string) => ({ "Content-Type": type, "Content-Disposition": `attachment; filename=orbit-${item}-${day}.${ext}` });
  if (kind === "vessels") {
    const rows = [["snapshot_utc", "vessel_id", "vessel_name", "vessel_type", "origin", "next_port", "distance_nm", "speed_kn", "scheduled_hours", "eta_hours", "eta_lower_80", "eta_upper_80", "risk", "source"],
      ...snapshot.vessels.map(v => [snapshot.timestamp, v.id, v.name, VESSEL_TYPES[v.type], v.from, v.to, v.distance, v.speed, v.schedule, v.eta.hours, v.eta.lower, v.eta.upper, v.risk, "synthetic_replay"])];
    return new Response(csv(rows), { headers: headers("text/csv; charset=utf-8", "csv", "vessels") });
  }
  if (kind === "ports") {
    const rows = [["snapshot_utc", "code", "name", "observed_load", "queue_proxy_hours", "horizon_hours", "forecast_load", "lower_80", "upper_80", "source"],
      ...snapshot.ports.flatMap(p => p.forecast.map(f => [snapshot.timestamp, p.code, p.name, p.load, p.wait, f.horizon, f.load, f.lower, f.upper, "synthetic_replay"]))];
    return new Response(csv(rows), { headers: headers("text/csv; charset=utf-8", "csv", "ports") });
  }
  const data = { ...snapshot, source: "synthetic_replay" };
  if (kind === "json") return new Response(JSON.stringify(data, null, 2), { headers: headers("application/json", "json", "replay") });
  return Response.json(data);
}
