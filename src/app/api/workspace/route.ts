import { readState, setFlag, validFlag } from "@/orbit/workspace";

export const dynamic = "force-dynamic";

export async function GET() {
  try { return Response.json(await readState()); }
  catch { return Response.json({ error: "Workspace storage is unavailable." }, { status: 503 }); }
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  if (!body || (body.kind !== "watch" && body.kind !== "acknowledged") || typeof body.itemId !== "string" || typeof body.value !== "boolean" || !validFlag(body.kind, body.itemId)) {
    return Response.json({ error: "Unknown workspace item or invalid flag." }, { status: 400 });
  }
  try {
    await setFlag(body.kind, body.itemId, body.value);
    return Response.json({ ok: true });
  } catch { return Response.json({ error: "Could not save this change." }, { status: 503 }); }
}
