import { notFound } from "next/navigation";
import { OrbitConsole } from "@/components/orbit/console";
import { DEFAULT_SNAPSHOT, isSnapshot, SECTIONS } from "@/orbit/shared";
import { workspace } from "@/orbit/workspace";

type Props = { params: Promise<{ section: string }>; searchParams: Promise<{ snapshot?: string; focus?: string }> };
export const dynamic = "force-dynamic";
export async function generateMetadata({ params }: Props) {
  const { section } = await params;
  const titles: Record<string, string> = { vessels: "Vessel Intelligence", ports: "Port Intelligence", anomalies: "Anomaly Centre", network: "Network Analysis", simulation: "Simulation Lab", models: "Model Observatory", data: "Data Observatory" };
  return { title: titles[section] ?? "Not Found" };
}

export default async function SectionPage({ params, searchParams }: Props) {
  const [{ section }, query] = await Promise.all([params, searchParams]);
  const matched = SECTIONS.find(s => s === section);
  if (!matched) notFound();
  const snapshot = isSnapshot(query.snapshot) ? query.snapshot : DEFAULT_SNAPSHOT;
  const focus = typeof query.focus === "string" ? query.focus : undefined;
  return <OrbitConsole key={`${matched}:${snapshot}:${focus ?? ""}`} section={matched} data={await workspace(snapshot)} focus={focus}/>;
}
