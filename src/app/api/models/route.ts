import { MODEL_REPORT } from "@/orbit/inference";

export function GET(request: Request) {
  const report = { ...MODEL_REPORT, limitations: "The benchmark uses synthetic observations and injected anomalies. Test results do not represent real AIS performance." };
  if (new URL(request.url).searchParams.has("download")) {
    return new Response(JSON.stringify(report, null, 2), { headers: { "Content-Type": "application/json", "Content-Disposition": `attachment; filename=${MODEL_REPORT.version}.json` } });
  }
  return Response.json(report);
}
