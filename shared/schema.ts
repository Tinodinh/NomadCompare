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

export const exchangeRatesCache = pgTable("exchange_rates_cache", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  baseCurrency: text("base_currency").notNull(),
  targetCurrency: text("target_currency").notNull(),
  rate: real("rate").notNull(),
  fetchedAt: timestamp("fetched_at").defaultNow(),
});

export const costOfLivingCache = pgTable("cost_of_living_cache", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  cityName: text("city_name").notNull(),
  country: text("country").notNull(),
  category: text("category").notNull(),
  itemName: text("item_name").notNull(),
  averagePrice: real("average_price").notNull(),
  minPrice: real("min_price"),
  maxPrice: real("max_price"),
  currency: text("currency").notNull(),
  source: text("source").notNull(),
  fetchedAt: timestamp("fetched_at").defaultNow(),
});

export const apiUsageTracking = pgTable("api_usage_tracking", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  apiName: text("api_name").notNull(),
  callCount: integer("call_count").notNull().default(0),
  monthYear: text("month_year").notNull(),
  estimatedCost: real("estimated_cost").default(0),
  lastUpdated: timestamp("last_updated").defaultNow(),
});

export const feedbackSubmissions = pgTable("feedback_submissions", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  name: text("name").notNull(),
  email: text("email").notNull(),
  feedback: text("feedback"),
  createdAt: timestamp("created_at").defaultNow(),
});

export const insertCitySchema = createInsertSchema(cities).omit({ id: true, lastUpdated: true });
export const insertQualityMetricsSchema = createInsertSchema(qualityMetrics).omit({ id: true, lastUpdated: true });
export const insertDetailedMetricsSchema = createInsertSchema(detailedMetrics).omit({ id: true, lastUpdated: true });
export const insertExchangeRateSchema = createInsertSchema(exchangeRatesCache).omit({ id: true, fetchedAt: true });
export const insertCostOfLivingSchema = createInsertSchema(costOfLivingCache).omit({ id: true, fetchedAt: true });
export const insertFeedbackSchema = createInsertSchema(feedbackSubmissions).omit({ id: true, createdAt: true });

export type City = typeof cities.$inferSelect;
export type QualityMetrics = typeof qualityMetrics.$inferSelect;
export type DetailedMetric = typeof detailedMetrics.$inferSelect;
export type ExchangeRate = typeof exchangeRatesCache.$inferSelect;
export type CostOfLivingItem = typeof costOfLivingCache.$inferSelect;
export type ApiUsage = typeof apiUsageTracking.$inferSelect;
export type FeedbackSubmission = typeof feedbackSubmissions.$inferSelect;
export type InsertFeedback = z.infer<typeof insertFeedbackSchema>;
export type InsertCity = z.infer<typeof insertCitySchema>;
export type InsertQualityMetrics = z.infer<typeof insertQualityMetricsSchema>;
export type InsertDetailedMetric = z.infer<typeof insertDetailedMetricsSchema>;
export type InsertExchangeRate = z.infer<typeof insertExchangeRateSchema>;
export type InsertCostOfLiving = z.infer<typeof insertCostOfLivingSchema>;

export type PopulationTier = 'town' | 'small' | 'medium' | 'large' | 'mega';
export type DataReliability = 'real' | 'estimated' | 'modeled';

export interface DataSourceInfo {
  source: string;
  reliability: DataReliability;
  lastUpdated: string;
  notes?: string;
}

export interface CityWithMetrics extends City {
  metrics: QualityMetrics | null;
  detailedMetrics?: DetailedMetric[];
  populationGrowthPct?: number;
  populationTier?: PopulationTier;
  dataSource?: DataSourceInfo;
  metricsDataSource?: DataSourceInfo;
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
