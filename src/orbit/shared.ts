export const SNAPSHOTS = ["2025-05-24", "2025-05-23", "2025-05-22", "2025-05-21", "2025-05-20", "2025-05-19", "2025-05-18"] as const;
export type Snapshot = (typeof SNAPSHOTS)[number];
export const DEFAULT_SNAPSHOT = SNAPSHOTS[0];
export const snapshotTime = (date: string) => `${date}T09:00:00Z`;
export function isSnapshot(date: unknown): date is Snapshot {
  return typeof date === "string" && (SNAPSHOTS as readonly string[]).includes(date);
}
export const formatDate = (date: string, year = true) => new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "short", day: "numeric", ...(year ? { year: "numeric" as const } : {}) }).format(new Date(date));
export const utcTime = (date: string | Date) => new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(date));
export const hours = (n: number, digits = 1) => `${n.toFixed(digits)} h`;
export const signedHours = (n: number) => `${n < 0 ? "−" : "+"}${Math.abs(n).toFixed(1)} h`;
export const severityForLoad = (load: number): Severity => load >= .82 ? "high" : load >= .68 ? "elevated" : "normal";
export const severityForDelay = (delay: number): Severity => delay >= 10 ? "high" : delay >= 5 ? "elevated" : "normal";
export type Severity = "high" | "elevated" | "normal";
export const VESSEL_TYPES = ["Container", "Bulk carrier", "Tanker"];

export const SCENARIOS = {
  congestion: { name: "Port congestion surge", description: "Increase expected queue time at the selected port.", unit: "% surge", initial: 40 },
  capacity: { name: "Temporary capacity loss", description: "Reduce available capacity and rescale the port queue.", unit: "% loss", initial: 30 },
  weather: { name: "Weather-related slowdown", description: "Reduce assumed sailing speed on connected corridors.", unit: "% slowdown", initial: 20 },
  closure: { name: "Port access closure", description: "Remove the port from alternative path calculations.", unit: "% closure", initial: 100 },
} as const;
export type ScenarioKind = keyof typeof SCENARIOS;
export type SimInput = { snapshot: Snapshot; port: string; kind: ScenarioKind; intensity: number };
export type SavedRun = SimInput & { id: string; createdAt: string };
export type FlagKind = "watch" | "acknowledged";

export const SECTIONS = ["vessels", "ports", "anomalies", "network", "simulation", "models", "data"] as const;
export type Section = "overview" | (typeof SECTIONS)[number];
export function sectionLink(section: Section, snapshot: Snapshot, focus?: string) {
  const params = new URLSearchParams();
  if (snapshot !== DEFAULT_SNAPSHOT) params.set("snapshot", snapshot);
  if (focus) params.set("focus", focus);
  const query = params.toString();
  return `${section === "overview" ? "/" : `/${section}`}${query ? `?${query}` : ""}`;
}
