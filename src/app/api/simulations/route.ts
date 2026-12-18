import { parseScenario, simulate } from "@/orbit/simulation";
import { logSimulation, readState } from "@/orbit/workspace";

export const dynamic = "force-dynamic";

export async function GET() {
  try { return Response.json({ runs: (await readState()).runs }); }
  catch { return Response.json({ error: "Scenario history is unavailable." }, { status: 503 }); }
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const input = parseScenario(body);
  if (!input) return Response.json({ error: "Choose a valid replay, port, and scenario intensity." }, { status: 400 });
  const result = simulate(input);
  if (body?.save === false) return Response.json({ result });
  try {
    const run = await logSimulation(input);
    return Response.json({ result, run }, { status: 201 });
  } catch {
    return Response.json({ result, warning: "The model ran, but could not save this run to the database." });
  }
}
