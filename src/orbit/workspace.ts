import { db } from "@/db";
import { simulationRuns, workspaceFlags } from "@/db/schema";
import { and, desc, eq } from "drizzle-orm";
import { MODEL_REPORT } from "./inference";
import { graphRanks } from "./network";
import { getSnapshot, snapshotHistory } from "./replay";
import { DEFAULT_SNAPSHOT, isSnapshot, type FlagKind, type SavedRun, type SimInput, type Snapshot } from "./shared";

function serializeRun(row: typeof simulationRuns.$inferSelect): SavedRun | null {
  if (!isSnapshot(row.snapshot)) return null;
  return { ...row, snapshot: row.snapshot, createdAt: row.createdAt.toISOString() };
}

export async function readState() {
  const [flags, runs] = await Promise.all([db.select().from(workspaceFlags), db.select().from(simulationRuns).orderBy(desc(simulationRuns.createdAt)).limit(10)]);
  return { watched: flags.filter(f => f.kind === "watch").map(f => f.itemId), acknowledged: flags.filter(f => f.kind === "acknowledged").map(f => f.itemId), runs: runs.map(serializeRun).filter((r): r is SavedRun => r !== null) };
}

export function validFlag(kind: FlagKind, itemId: string) {
  if (kind === "watch") return getSnapshot(DEFAULT_SNAPSHOT).vessels.some(v => v.id === itemId);
  const date = itemId.split(":", 1)[0];
  return isSnapshot(date) && getSnapshot(date).alerts.some(a => a.id === itemId);
}

export async function setFlag(kind: FlagKind, itemId: string, value: boolean) {
  if (value) await db.insert(workspaceFlags).values({ kind, itemId }).onConflictDoNothing();
  else await db.delete(workspaceFlags).where(and(eq(workspaceFlags.kind, kind), eq(workspaceFlags.itemId, itemId)));
}

export async function logSimulation(input: SimInput) {
  const [row] = await db.insert(simulationRuns).values(input).returning();
  return serializeRun(row)!;
}

const ranks = graphRanks();
export async function workspace(snapshot: Snapshot) {
  const state = await readState().catch((err: unknown) => {
    console.error("ORBIT workspace state unavailable", err instanceof Error ? err.message : err);
    return null;
  });
  return { ...getSnapshot(snapshot), history: snapshotHistory(snapshot), models: MODEL_REPORT, ranks,
    storageOk: state !== null, state: state ?? { watched: [], acknowledged: [], runs: [] } };
}

export type WorkspacePayload = Awaited<ReturnType<typeof workspace>>;
