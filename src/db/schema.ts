import { index, integer, pgTable, primaryKey, text, timestamp, uuid } from "drizzle-orm/pg-core";

export const workspaceFlags = pgTable("orbit_workspace_flags", {
  kind: text("kind", { enum: ["watch", "acknowledged"] }).notNull(),
  itemId: text("item_id").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [primaryKey({ columns: [t.kind, t.itemId] })]);

export const simulationRuns = pgTable("orbit_simulation_runs", {
  id: uuid("id").primaryKey().defaultRandom(),
  snapshot: text("snapshot").notNull(),
  port: text("port").notNull(),
  kind: text("kind", { enum: ["congestion", "capacity", "weather", "closure"] }).notNull(),
  intensity: integer("intensity").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("orbit_simulation_runs_created_idx").on(t.createdAt)]);
