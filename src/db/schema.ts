import { sql } from "drizzle-orm";
import {
  check,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  varchar,
} from "drizzle-orm/pg-core";

export const pastes = pgTable(
  "pastes",
  {
    id: varchar("id", { length: 32 }).primaryKey(),
    content: text("content").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
      .notNull()
      .defaultNow(),
    expiresAt: timestamp("expires_at", { withTimezone: true, mode: "date" }),
    maxViews: integer("max_views"),
    viewCount: integer("view_count").notNull().default(0),
  },
  (table) => [
    index("pastes_expires_at_idx").on(table.expiresAt),
    check("pastes_content_non_empty", sql`char_length(${table.content}) > 0`),
    check(
      "pastes_max_views_positive",
      sql`${table.maxViews} IS NULL OR ${table.maxViews} >= 1`,
    ),
    check("pastes_view_count_non_negative", sql`${table.viewCount} >= 0`),
    check(
      "pastes_view_count_within_max",
      sql`${table.maxViews} IS NULL OR ${table.viewCount} <= ${table.maxViews}`,
    ),
  ],
);

export type PasteRow = typeof pastes.$inferSelect;
export type NewPasteRow = typeof pastes.$inferInsert;
