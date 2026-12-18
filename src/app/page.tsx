import { OrbitConsole } from "@/components/orbit/console";
import { DEFAULT_SNAPSHOT, isSnapshot } from "@/orbit/shared";
import { workspace } from "@/orbit/workspace";

export const dynamic = "force-dynamic";
export default async function HomePage({ searchParams }: { searchParams: Promise<{ snapshot?: string }> }) {
  const query = await searchParams;
  const snapshot = isSnapshot(query.snapshot) ? query.snapshot : DEFAULT_SNAPSHOT;
  return <OrbitConsole key={`overview:${snapshot}`} section="overview" data={await workspace(snapshot)}/>;
}
