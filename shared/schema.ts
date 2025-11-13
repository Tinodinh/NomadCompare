import { sql } from "drizzle-orm";
import { pgTable, text, varchar, real, integer, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

export const cities = pgTable("cities", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  name: text("name").notNull(),
  country: text("country").notNull(),
  latitude: real("latitude"),
  longitude: real("longitude"),
  population: integer("population"),
  lastUpdated: timestamp("last_updated").defaultNow(),
});

export const qualityMetrics = pgTable("quality_metrics", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  cityId: varchar("city_id").notNull().references(() => cities.id),
  economicScore: real("economic_score"),
  housingScore: real("housing_score"),
  healthScore: real("health_score"),
  safetyScore: real("safety_score"),
  educationScore: real("education_score"),
  transportationScore: real("transportation_score"),
  environmentScore: real("environment_score"),
  cultureScore: real("culture_score"),
  governanceScore: real("governance_score"),
  infrastructureScore: real("infrastructure_score"),
  overallScore: real("overall_score"),
  lastUpdated: timestamp("last_updated").defaultNow(),
});

export const detailedMetrics = pgTable("detailed_metrics", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  cityId: varchar("city_id").notNull().references(() => cities.id),
  metricName: text("metric_name").notNull(),
  metricValue: real("metric_value"),
  metricUnit: text("metric_unit"),
  category: text("category"),
  source: text("source"),
  lastUpdated: timestamp("last_updated").defaultNow(),
});

export const insertCitySchema = createInsertSchema(cities).omit({ id: true, lastUpdated: true });
export const insertQualityMetricsSchema = createInsertSchema(qualityMetrics).omit({ id: true, lastUpdated: true });
export const insertDetailedMetricsSchema = createInsertSchema(detailedMetrics).omit({ id: true, lastUpdated: true });

export type City = typeof cities.$inferSelect;
export type QualityMetrics = typeof qualityMetrics.$inferSelect;
export type DetailedMetric = typeof detailedMetrics.$inferSelect;
export type InsertCity = z.infer<typeof insertCitySchema>;
export type InsertQualityMetrics = z.infer<typeof insertQualityMetricsSchema>;
export type InsertDetailedMetric = z.infer<typeof insertDetailedMetricsSchema>;

export interface CityWithMetrics extends City {
  metrics: QualityMetrics | null;
  detailedMetrics?: DetailedMetric[];
}

export const DEFAULT_WEIGHTS = {
  economic: 0.20,
  housing: 0.15,
  health: 0.15,
  safety: 0.15,
  education: 0.10,
  transportation: 0.10,
  environment: 0.05,
  culture: 0.05,
  governance: 0.03,
  infrastructure: 0.02,
};

export const CATEGORY_LABELS = {
  economic: "Economic",
  housing: "Housing",
  health: "Health",
  safety: "Safety",
  education: "Education",
  transportation: "Transportation",
  environment: "Environment",
  culture: "Culture",
  governance: "Governance",
  infrastructure: "Infrastructure",
};
