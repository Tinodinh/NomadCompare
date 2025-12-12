import { db } from "../db";
import { costOfLivingCache, apiUsageTracking } from "@shared/schema";
import { eq, and, gt } from "drizzle-orm";
import { convertCurrency } from "./currencyService";

const CACHE_TTL_HOURS = 48;
const MONTHLY_API_BUDGET = 10;
const COST_PER_API_CALL = 0.006;

// RapidAPI Cost of Living API configuration
const RAPIDAPI_HOST = "cost-of-living-and-prices.p.rapidapi.com";
const RAPIDAPI_BASE_URL = `https://${RAPIDAPI_HOST}`;

export interface CostCategory {
  category: string;
  label: string;
  items: CostItem[];
  averageCost: number;
  budgetCost: number;
  valueCost: number;
  luxuryCost: number;
}

export interface CostItem {
  name: string;
  averagePrice: number;
  minPrice?: number;
  maxPrice?: number;
  budgetPrice: number;
  valuePrice: number;
  luxuryPrice: number;
}

export interface CostOfLivingData {
  cityName: string;
  country: string;
  currency: string;
  categories: CostCategory[];
  totalMonthlyCost: number;
  budgetTotal: number;
  valueTotal: number;
  luxuryTotal: number;
  costTrendPct: number; // Annual cost change percentage (e.g., 5.2 = +5.2% YoY)
  source: string;
  lastUpdated: Date;
  isLiveData: boolean;
}

const COST_CATEGORIES = [
  { key: "rent", label: "Rent (1BR Apartment)" },
  { key: "food", label: "Food & Groceries" },
  { key: "transportation", label: "Transportation" },
  { key: "utilities", label: "Utilities" },
  { key: "internet", label: "Internet & Phone" },
  { key: "healthcare", label: "Healthcare" },
  { key: "entertainment", label: "Entertainment" },
];

// Cities with curated Numbeo-verified data - prefer static over API for accuracy
const CURATED_CITIES = [
  "Da Nang", "Ho Chi Minh City", "Hanoi", "Seoul", "Busan", "Taipei", "Bangkok", 
  "Chiang Mai", "Koh Samui", "Phuket", "Tokyo", "Singapore", "Nairobi", "Cape Town", 
  "Lisbon", "Berlin", "Mexico City", "Medellin", "Bali", "Kuala Lumpur", "Buenos Aires"
];

export async function getCostOfLiving(
  cityName: string,
  country: string,
  targetCurrency: string = "USD"
): Promise<CostOfLivingData> {
  // For curated cities, prefer static data over API for accuracy
  if (CURATED_CITIES.includes(cityName)) {
    const staticData = getStaticCostData(cityName, country);
    if (staticData.source !== "Default Estimates") {
      return formatCostData(staticData, cityName, country, targetCurrency, false);
    }
  }
  
  const cacheExpiry = new Date(Date.now() - CACHE_TTL_HOURS * 60 * 60 * 1000);
  
  const cachedData = await db
    .select()
    .from(costOfLivingCache)
    .where(
      and(
        eq(costOfLivingCache.cityName, cityName),
        eq(costOfLivingCache.country, country),
        gt(costOfLivingCache.fetchedAt, cacheExpiry)
      )
    );

  if (cachedData.length > 0) {
    return formatCachedData(cachedData, cityName, country, targetCurrency, true);
  }

  const canMakeApiCall = await checkApiQuota();
  
  if (canMakeApiCall) {
    try {
      const liveData = await fetchFromExternalApi(cityName, country);
      if (liveData) {
        await cacheCostData(liveData, cityName, country);
        await incrementApiUsage();
        return formatCostData(liveData, cityName, country, targetCurrency, true);
      }
    } catch (error) {
      console.error("Error fetching live cost data:", error);
    }
  }

  const staticData = getStaticCostData(cityName, country);
  return formatCostData(staticData, cityName, country, targetCurrency, false);
}

async function checkApiQuota(): Promise<boolean> {
  const monthYear = new Date().toISOString().slice(0, 7);
  
  const usage = await db
    .select()
    .from(apiUsageTracking)
    .where(
      and(
        eq(apiUsageTracking.apiName, "cost_of_living"),
        eq(apiUsageTracking.monthYear, monthYear)
      )
    );

  if (usage.length === 0) {
    return true;
  }

  const estimatedCost = (usage[0].callCount || 0) * COST_PER_API_CALL;
  return estimatedCost < MONTHLY_API_BUDGET;
}

async function incrementApiUsage(): Promise<void> {
  const monthYear = new Date().toISOString().slice(0, 7);
  
  const existing = await db
    .select()
    .from(apiUsageTracking)
    .where(
      and(
        eq(apiUsageTracking.apiName, "cost_of_living"),
        eq(apiUsageTracking.monthYear, monthYear)
      )
    );

  if (existing.length === 0) {
    await db.insert(apiUsageTracking).values({
      apiName: "cost_of_living",
      monthYear,
      callCount: 1,
      estimatedCost: COST_PER_API_CALL,
    });
  } else {
    const newCount = (existing[0].callCount || 0) + 1;
    await db
      .update(apiUsageTracking)
      .set({
        callCount: newCount,
        estimatedCost: newCount * COST_PER_API_CALL,
        lastUpdated: new Date(),
      })
      .where(eq(apiUsageTracking.id, existing[0].id));
  }
}

async function fetchFromExternalApi(cityName: string, country: string): Promise<any | null> {
  const apiKey = process.env.RAPIDAPI_KEY;
  
  if (!apiKey) {
    console.log("RapidAPI key not configured, using static data");
    return null;
  }

  try {
    // First, get city prices from the API
    const encodedCity = encodeURIComponent(cityName);
    const response = await fetch(
      `${RAPIDAPI_BASE_URL}/prices?city_name=${encodedCity}&country_name=${encodeURIComponent(country)}`,
      {
        method: 'GET',
        headers: {
          'X-RapidAPI-Key': apiKey,
          'X-RapidAPI-Host': RAPIDAPI_HOST,
        },
      }
    );

    if (!response.ok) {
      console.error(`RapidAPI error: ${response.status} ${response.statusText}`);
      return null;
    }

    const data = await response.json();
    
    if (!data.prices || data.prices.length === 0) {
      console.log(`No price data found for ${cityName}, ${country}`);
      return null;
    }

    // Transform the API response to our format
    return transformApiResponse(data, cityName, country);
  } catch (error) {
    console.error("Error fetching from RapidAPI:", error);
    return null;
  }
}

// Transform RapidAPI response to our internal format
function transformApiResponse(apiData: any, cityName: string, country: string): any {
  const prices = apiData.prices || [];
  // Get currency from first price item's currency_code, or fallback to USD
  const currency = prices[0]?.currency_code || apiData.currency || "USD";
  
  // Group prices by our categories
  const categoryItems: Record<string, Array<{ name: string; averagePrice: number; minPrice?: number; maxPrice?: number }>> = {
    rent: [],
    food: [],
    transportation: [],
    utilities: [],
    internet: [],
    healthcare: [],
    entertainment: [],
  };
  
  for (const item of prices) {
    const itemName = item.item_name || item.good_name || "";
    const itemNameLower = itemName.toLowerCase();
    const avgPrice = parseFloat(item.avg) || parseFloat(item.average_price) || 0;
    const minPrice = parseFloat(item.min) || parseFloat(item.min_price) || undefined;
    const maxPrice = parseFloat(item.max) || parseFloat(item.max_price) || undefined;
    const category = item.category_name || "";
    
    // Skip if no valid price
    if (avgPrice <= 0) continue;
    
    // SKIP items that are NOT monthly costs
    // Skip property PURCHASE prices (per square meter)
    if (itemNameLower.includes("per square meter") || itemNameLower.includes("to buy")) continue;
    // Skip car purchases
    if (itemNameLower.includes("volkswagen") || itemNameLower.includes("toyota") || 
        itemNameLower.includes("new car") || itemNameLower.includes("equivalent new")) continue;
    // Skip school fees (yearly)
    if (itemNameLower.includes("school") || itemNameLower.includes("preschool") || 
        itemNameLower.includes("kindergarten") || itemNameLower.includes("yearly")) continue;
    // Skip salary data
    if (itemNameLower.includes("salary") || itemNameLower.includes("mortgage")) continue;
    
    // Map to our category - only include relevant monthly costs
    let targetCategory: string | null = null;
    let monthlyPrice = avgPrice;
    let monthlyMin = minPrice;
    let monthlyMax = maxPrice;
    
    // RENT: Only monthly apartment rentals
    if (category.includes("Rent Per Month") || 
        (itemNameLower.includes("apartment") && !itemNameLower.includes("buy"))) {
      targetCategory = "rent";
    }
    // FOOD: Restaurants and groceries
    else if (category.includes("Restaurant") || category.includes("Market")) {
      targetCategory = "food";
      // Estimate monthly food costs from per-item prices
      if (itemNameLower.includes("meal") && !itemNameLower.includes("mcmeal")) {
        // Assume 8 restaurant meals per month for a representative cost
        monthlyPrice = avgPrice * 8;
        monthlyMin = minPrice ? minPrice * 8 : undefined;
        monthlyMax = maxPrice ? maxPrice * 8 : undefined;
      } else if (!itemNameLower.includes("meal")) {
        // Individual grocery items - estimate monthly consumption
        monthlyPrice = avgPrice * 4; // 4 units per month avg
        monthlyMin = minPrice ? minPrice * 4 : undefined;
        monthlyMax = maxPrice ? maxPrice * 4 : undefined;
      }
    }
    // TRANSPORTATION: Only transit passes, taxi, gas - NOT cars
    else if (category.includes("Transportation")) {
      if (itemNameLower.includes("monthly pass") || itemNameLower.includes("one-way") ||
          itemNameLower.includes("taxi") || itemNameLower.includes("gasoline") ||
          itemNameLower.includes("petrol")) {
        targetCategory = "transportation";
        // Estimate monthly from one-way tickets
        if (itemNameLower.includes("one-way")) {
          monthlyPrice = avgPrice * 44; // ~44 trips/month
          monthlyMin = minPrice ? minPrice * 44 : undefined;
          monthlyMax = maxPrice ? maxPrice * 44 : undefined;
        } else if (itemNameLower.includes("gasoline") || itemNameLower.includes("petrol")) {
          monthlyPrice = avgPrice * 40; // ~40 liters/month
          monthlyMin = minPrice ? minPrice * 40 : undefined;
          monthlyMax = maxPrice ? maxPrice * 40 : undefined;
        }
      }
    }
    // UTILITIES
    else if (category.includes("Utilities")) {
      targetCategory = "utilities";
    }
    // INTERNET & PHONE
    else if (itemNameLower.includes("internet") || itemNameLower.includes("mobile") ||
             (itemNameLower.includes("prepaid") && itemNameLower.includes("min"))) {
      targetCategory = "internet";
      // Per-minute mobile tariff - estimate 500 minutes/month
      if (itemNameLower.includes("prepaid") && itemNameLower.includes("min")) {
        monthlyPrice = avgPrice * 500;
        monthlyMin = minPrice ? minPrice * 500 : undefined;
        monthlyMax = maxPrice ? maxPrice * 500 : undefined;
      }
    }
    // HEALTHCARE: Doctor visits, not schools
    else if (itemNameLower.includes("doctor") || itemNameLower.includes("cold") ||
             itemNameLower.includes("medicine") || itemNameLower.includes("antibiotic")) {
      targetCategory = "healthcare";
    }
    // ENTERTAINMENT: Fitness, movies, sports
    else if (category.includes("Sport") || category.includes("Leisure") ||
             itemNameLower.includes("fitness") || itemNameLower.includes("gym") ||
             itemNameLower.includes("movie") || itemNameLower.includes("cinema") ||
             itemNameLower.includes("tennis") || itemNameLower.includes("club")) {
      targetCategory = "entertainment";
    }
    
    if (targetCategory) {
      categoryItems[targetCategory].push({
        name: itemName,
        averagePrice: monthlyPrice,
        minPrice: monthlyMin,
        maxPrice: monthlyMax,
      });
    }
  }
  
  // Ensure we have at least rent data - aggregate to single representative items per category
  const categories = [
    {
      key: "rent",
      items: aggregateCategoryItems(categoryItems.rent, "rent"),
    },
    {
      key: "food",
      items: aggregateCategoryItems(categoryItems.food, "food"),
    },
    {
      key: "transportation",
      items: aggregateCategoryItems(categoryItems.transportation, "transportation"),
    },
    {
      key: "utilities",
      items: aggregateCategoryItems(categoryItems.utilities, "utilities"),
    },
    {
      key: "internet",
      items: aggregateCategoryItems(categoryItems.internet, "internet"),
    },
    {
      key: "healthcare",
      items: aggregateCategoryItems(categoryItems.healthcare, "healthcare"),
    },
    {
      key: "entertainment",
      items: aggregateCategoryItems(categoryItems.entertainment, "entertainment"),
    },
  ];
  
  return {
    currency,
    source: "RapidAPI Cost of Living",
    categories,
  };
}

// Minimum reasonable monthly costs by category (in USD) to filter out garbage data
const MIN_MONTHLY_COSTS: Record<string, number> = {
  rent: 50,           // Even cheapest places have some rent
  food: 20,           // Monthly food must be at least this
  transportation: 5,  // Some transport cost
  utilities: 10,      // Basic utilities
  internet: 5,        // Monthly internet/phone
  healthcare: 5,      // Doctor visit cost
  entertainment: 2,   // Basic entertainment
};

// Aggregate multiple items into representative category items
function aggregateCategoryItems(
  items: Array<{ name: string; averagePrice: number; minPrice?: number; maxPrice?: number }>,
  categoryKey: string
): Array<{ name: string; averagePrice: number; minPrice?: number; maxPrice?: number }> {
  if (items.length === 0) {
    // Return default estimates if no data
    return getDefaultCategoryItems(categoryKey);
  }
  
  const minCost = MIN_MONTHLY_COSTS[categoryKey] || 1;
  
  // Keep top 3-5 most relevant items per category, filtering out near-zero values
  const relevantItems = items
    .filter(item => item.averagePrice >= minCost)
    .sort((a, b) => b.averagePrice - a.averagePrice)
    .slice(0, 5);
  
  if (relevantItems.length === 0) {
    return getDefaultCategoryItems(categoryKey);
  }
  
  return relevantItems;
}

// Default items when API doesn't have data for a category
function getDefaultCategoryItems(categoryKey: string): Array<{ name: string; averagePrice: number; minPrice?: number; maxPrice?: number }> {
  const defaults: Record<string, Array<{ name: string; averagePrice: number; minPrice?: number; maxPrice?: number }>> = {
    rent: [
      { name: "1BR City Center", averagePrice: 1500, minPrice: 1000, maxPrice: 2200 },
      { name: "1BR Outside Center", averagePrice: 1000, minPrice: 700, maxPrice: 1400 },
    ],
    food: [
      { name: "Groceries (Monthly)", averagePrice: 350, minPrice: 250, maxPrice: 500 },
      { name: "Restaurant Meal", averagePrice: 15, minPrice: 10, maxPrice: 25 },
    ],
    transportation: [
      { name: "Monthly Transit Pass", averagePrice: 70, minPrice: 50, maxPrice: 100 },
    ],
    utilities: [
      { name: "Electric/Gas/Water", averagePrice: 150, minPrice: 100, maxPrice: 200 },
    ],
    internet: [
      { name: "Internet (60 Mbps)", averagePrice: 55, minPrice: 40, maxPrice: 80 },
      { name: "Mobile Plan", averagePrice: 45, minPrice: 25, maxPrice: 70 },
    ],
    healthcare: [
      { name: "Doctor Visit", averagePrice: 100, minPrice: 60, maxPrice: 150 },
    ],
    entertainment: [
      { name: "Gym Membership", averagePrice: 50, minPrice: 30, maxPrice: 80 },
      { name: "Movie Ticket", averagePrice: 12, minPrice: 8, maxPrice: 16 },
    ],
  };
  
  return defaults[categoryKey] || [];
}

async function cacheCostData(data: any, cityName: string, country: string): Promise<void> {
  await db.delete(costOfLivingCache).where(
    and(
      eq(costOfLivingCache.cityName, cityName),
      eq(costOfLivingCache.country, country)
    )
  );

  for (const category of data.categories) {
    for (const item of category.items) {
      await db.insert(costOfLivingCache).values({
        cityName,
        country,
        category: category.key,
        itemName: item.name,
        averagePrice: item.averagePrice,
        minPrice: item.minPrice,
        maxPrice: item.maxPrice,
        currency: data.currency,
        source: data.source,
      });
    }
  }
}

function calculateTierPrices(minPrice: number | undefined, maxPrice: number | undefined, avgPrice: number): { budget: number; value: number; luxury: number } {
  const min = minPrice ?? avgPrice * 0.7;
  const max = maxPrice ?? avgPrice * 1.3;
  const range = max - min;
  
  return {
    budget: min + range * 0.17,
    value: min + range * 0.5,
    luxury: min + range * 0.83,
  };
}

async function formatCachedData(
  cachedData: any[],
  cityName: string,
  country: string,
  targetCurrency: string,
  isLiveData: boolean
): Promise<CostOfLivingData> {
  const categories: CostCategory[] = [];
  const categoryMap: Record<string, CostItem[]> = {};
  const baseCurrency = cachedData[0]?.currency || "USD";

  for (const item of cachedData) {
    if (!categoryMap[item.category]) {
      categoryMap[item.category] = [];
    }
    
    let avgPrice = item.averagePrice;
    let minPrice = item.minPrice;
    let maxPrice = item.maxPrice;
    
    if (baseCurrency !== targetCurrency) {
      avgPrice = await convertCurrency(avgPrice, baseCurrency, targetCurrency);
      if (minPrice) minPrice = await convertCurrency(minPrice, baseCurrency, targetCurrency);
      if (maxPrice) maxPrice = await convertCurrency(maxPrice, baseCurrency, targetCurrency);
    }
    
    // Skip items below minimum threshold (garbage data filter)
    const minCost = MIN_MONTHLY_COSTS[item.category] || 1;
    if (avgPrice < minCost) {
      continue;
    }
    
    const tiers = calculateTierPrices(minPrice, maxPrice, avgPrice);
    
    categoryMap[item.category].push({
      name: item.itemName,
      averagePrice: avgPrice,
      minPrice,
      maxPrice,
      budgetPrice: tiers.budget,
      valuePrice: tiers.value,
      luxuryPrice: tiers.luxury,
    });
  }

  let totalMonthlyCost = 0;
  let budgetTotal = 0;
  let valueTotal = 0;
  let luxuryTotal = 0;
  
  for (const cat of COST_CATEGORIES) {
    let items = categoryMap[cat.key] || [];
    
    // If no valid items after filtering, use defaults
    if (items.length === 0) {
      const defaultItems = getDefaultCategoryItems(cat.key);
      items = defaultItems.map(item => {
        const tiers = calculateTierPrices(item.minPrice, item.maxPrice, item.averagePrice);
        return {
          name: item.name,
          averagePrice: item.averagePrice,
          minPrice: item.minPrice,
          maxPrice: item.maxPrice,
          budgetPrice: tiers.budget,
          valuePrice: tiers.value,
          luxuryPrice: tiers.luxury,
        };
      });
    }
    
    const avgCost = items.reduce((sum, item) => sum + item.averagePrice, 0);
    const budgetCost = items.reduce((sum, item) => sum + item.budgetPrice, 0);
    const valueCost = items.reduce((sum, item) => sum + item.valuePrice, 0);
    const luxuryCost = items.reduce((sum, item) => sum + item.luxuryPrice, 0);
    
    totalMonthlyCost += avgCost;
    budgetTotal += budgetCost;
    valueTotal += valueCost;
    luxuryTotal += luxuryCost;
    
    categories.push({
      category: cat.key,
      label: cat.label,
      items,
      averageCost: avgCost,
      budgetCost,
      valueCost,
      luxuryCost,
    });
  }

  return {
    cityName,
    country,
    currency: targetCurrency,
    categories,
    totalMonthlyCost,
    budgetTotal,
    valueTotal,
    luxuryTotal,
    costTrendPct: getCostTrend(cityName, country),
    source: cachedData[0]?.source || "Cached Data",
    lastUpdated: cachedData[0]?.fetchedAt || new Date(),
    isLiveData,
  };
}

async function formatCostData(
  data: any,
  cityName: string,
  country: string,
  targetCurrency: string,
  isLiveData: boolean
): Promise<CostOfLivingData> {
  const categories: CostCategory[] = [];
  let totalMonthlyCost = 0;
  let budgetTotal = 0;
  let valueTotal = 0;
  let luxuryTotal = 0;
  const baseCurrency = data.currency || "USD";

  for (const cat of data.categories) {
    const items: CostItem[] = [];
    let categoryTotal = 0;
    let categoryBudget = 0;
    let categoryValue = 0;
    let categoryLuxury = 0;
    
    for (const item of cat.items) {
      let avgPrice = item.averagePrice;
      let minPrice = item.minPrice;
      let maxPrice = item.maxPrice;
      
      if (baseCurrency !== targetCurrency) {
        avgPrice = await convertCurrency(avgPrice, baseCurrency, targetCurrency);
        if (minPrice) minPrice = await convertCurrency(minPrice, baseCurrency, targetCurrency);
        if (maxPrice) maxPrice = await convertCurrency(maxPrice, baseCurrency, targetCurrency);
      }
      
      const tiers = calculateTierPrices(minPrice, maxPrice, avgPrice);
      
      items.push({
        name: item.name,
        averagePrice: avgPrice,
        minPrice,
        maxPrice,
        budgetPrice: tiers.budget,
        valuePrice: tiers.value,
        luxuryPrice: tiers.luxury,
      });
      categoryTotal += avgPrice;
      categoryBudget += tiers.budget;
      categoryValue += tiers.value;
      categoryLuxury += tiers.luxury;
    }
    
    totalMonthlyCost += categoryTotal;
    budgetTotal += categoryBudget;
    valueTotal += categoryValue;
    luxuryTotal += categoryLuxury;
    
    categories.push({
      category: cat.key,
      label: cat.label,
      items,
      averageCost: categoryTotal,
      budgetCost: categoryBudget,
      valueCost: categoryValue,
      luxuryCost: categoryLuxury,
    });
  }

  return {
    cityName,
    country,
    currency: targetCurrency,
    categories,
    totalMonthlyCost,
    budgetTotal,
    valueTotal,
    luxuryTotal,
    costTrendPct: data.costTrendPct ?? getCostTrend(cityName, country),
    source: data.source,
    lastUpdated: new Date(),
    isLiveData,
  };
}

// Cost trend data: Annual percentage change in cost of living (positive = increasing, negative = decreasing)
// Based on 2023-2024 cost of living trends from various reports
function getCostTrend(cityName: string, country: string): number {
  const trendData: Record<string, number> = {
    // Rapidly increasing costs (>6% annual)
    "Lisbon": 8.5,      // Portugal has seen major rent increases
    "Dubai": 7.2,       // Strong expat demand
    "Miami": 6.8,       // Florida boom
    "Austin": 6.5,      // Tech migration
    "Nashville": 6.3,   // Growing popularity
    "Bali": 6.0,        // Digital nomad surge
    "Phuket": 5.8,      // Tourism recovery + expats
    
    // Moderately increasing (3-6% annual)
    "Bangkok": 5.2,     // Growing digital nomad hub
    "Koh Samui": 4.5,   // Island tourism growth
    "Ho Chi Minh City": 4.8, // Expat growth + development
    "Mexico City": 4.8, // Peso strength + remote workers
    "Medellin": 4.5,    // Digital nomad influx
    "Hanoi": 4.2,       // Growing tech hub
    "Berlin": 4.2,      // Continued housing pressure
    "Kuala Lumpur": 4.0, // Growing expat destination
    "Singapore": 3.8,   // Steady increase
    "Chiang Mai": 3.5,  // Nomad hub growth
    "Sydney": 3.5,      // Slow recovery
    "Toronto": 3.2,     // Housing costs rising
    "London": 3.0,      // Post-Brexit stabilization
    
    // Stable (0-3% annual)
    "Tokyo": 2.5,       // Yen weakness offsetting
    "Seoul": 2.2,       // Relatively stable
    "Taipei": 1.8,      // Low inflation
    "Da Nang": 2.0,     // Steady growth
    "Busan": 1.5,       // Cheaper than Seoul
    "San Francisco": 1.2, // Tech downturn impact
    "New York": 2.8,    // Always expensive
    
    // Decreasing or flat (-3% to 0%)
    "Nairobi": -0.5,    // Currency volatility
    "Cape Town": -1.2,  // Rand weakness
    "Buenos Aires": -2.5, // Peso crisis (in USD terms)
    "Cairo": -1.8,      // Currency devaluation
    "Istanbul": -3.0,   // Lira depreciation
  };
  
  // Check for exact city match
  if (trendData[cityName] !== undefined) {
    return trendData[cityName];
  }
  
  // Regional defaults based on country
  const regionalDefaults: Record<string, number> = {
    "United States": 3.2,
    "Canada": 2.8,
    "United Kingdom": 2.5,
    "Germany": 3.5,
    "France": 2.2,
    "Japan": 1.5,
    "South Korea": 2.0,
    "Taiwan": 1.8,
    "Thailand": 4.0,
    "Vietnam": 3.5,
    "Indonesia": 3.0,
    "Philippines": 2.8,
    "Malaysia": 2.5,
    "Singapore": 3.8,
    "Australia": 3.0,
    "New Zealand": 2.5,
    "Portugal": 6.5,
    "Spain": 3.5,
    "Italy": 2.0,
    "Netherlands": 3.8,
    "Mexico": 4.5,
    "Colombia": 4.0,
    "Brazil": 2.5,
    "Argentina": -2.0,
    "Chile": 2.0,
    "Kenya": 1.0,
    "South Africa": -0.5,
    "Egypt": -1.5,
    "UAE": 5.5,
    "Turkey": -2.5,
    "India": 3.5,
    "China": 1.5,
  };
  
  return regionalDefaults[country] ?? 2.5; // Default to moderate 2.5% increase
}

function getStaticCostData(cityName: string, country: string): any {
  const cityData: Record<string, any> = {
    "San Francisco": {
      currency: "USD",
      source: "Static Estimates (2024)",
      categories: [
        {
          key: "rent",
          items: [
            { name: "1BR City Center", averagePrice: 3200, minPrice: 2800, maxPrice: 4000 },
            { name: "1BR Outside Center", averagePrice: 2400, minPrice: 2000, maxPrice: 2800 },
          ],
        },
        {
          key: "food",
          items: [
            { name: "Groceries (Monthly)", averagePrice: 450, minPrice: 350, maxPrice: 600 },
            { name: "Restaurant Meal", averagePrice: 22, minPrice: 15, maxPrice: 35 },
            { name: "Coffee", averagePrice: 5.50, minPrice: 4, maxPrice: 7 },
          ],
        },
        {
          key: "transportation",
          items: [
            { name: "Monthly Transit Pass", averagePrice: 81, minPrice: 81, maxPrice: 81 },
            { name: "Taxi (5km)", averagePrice: 18, minPrice: 15, maxPrice: 25 },
            { name: "Gas (1L)", averagePrice: 1.35, minPrice: 1.20, maxPrice: 1.50 },
          ],
        },
        {
          key: "utilities",
          items: [
            { name: "Electric/Gas/Water", averagePrice: 180, minPrice: 120, maxPrice: 250 },
          ],
        },
        {
          key: "internet",
          items: [
            { name: "Internet (60 Mbps)", averagePrice: 75, minPrice: 50, maxPrice: 100 },
            { name: "Mobile Plan", averagePrice: 65, minPrice: 40, maxPrice: 90 },
          ],
        },
        {
          key: "healthcare",
          items: [
            { name: "Doctor Visit", averagePrice: 150, minPrice: 100, maxPrice: 250 },
            { name: "Health Insurance (Monthly)", averagePrice: 450, minPrice: 300, maxPrice: 700 },
          ],
        },
        {
          key: "entertainment",
          items: [
            { name: "Gym Membership", averagePrice: 85, minPrice: 40, maxPrice: 150 },
            { name: "Movie Ticket", averagePrice: 17, minPrice: 14, maxPrice: 22 },
          ],
        },
      ],
    },
    "Tokyo": {
      currency: "JPY",
      source: "Static Estimates (2024)",
      categories: [
        {
          key: "rent",
          items: [
            { name: "1BR City Center", averagePrice: 180000, minPrice: 140000, maxPrice: 250000 },
            { name: "1BR Outside Center", averagePrice: 95000, minPrice: 70000, maxPrice: 130000 },
          ],
        },
        {
          key: "food",
          items: [
            { name: "Groceries (Monthly)", averagePrice: 45000, minPrice: 35000, maxPrice: 60000 },
            { name: "Restaurant Meal", averagePrice: 1200, minPrice: 800, maxPrice: 2000 },
            { name: "Coffee", averagePrice: 450, minPrice: 350, maxPrice: 600 },
          ],
        },
        {
          key: "transportation",
          items: [
            { name: "Monthly Transit Pass", averagePrice: 10000, minPrice: 8000, maxPrice: 15000 },
            { name: "Taxi (5km)", averagePrice: 2500, minPrice: 2000, maxPrice: 3500 },
          ],
        },
        {
          key: "utilities",
          items: [
            { name: "Electric/Gas/Water", averagePrice: 18000, minPrice: 12000, maxPrice: 25000 },
          ],
        },
        {
          key: "internet",
          items: [
            { name: "Internet (60 Mbps)", averagePrice: 5500, minPrice: 4000, maxPrice: 7000 },
            { name: "Mobile Plan", averagePrice: 6000, minPrice: 3000, maxPrice: 10000 },
          ],
        },
        {
          key: "healthcare",
          items: [
            { name: "Doctor Visit", averagePrice: 5000, minPrice: 3000, maxPrice: 8000 },
            { name: "Health Insurance (Monthly)", averagePrice: 25000, minPrice: 15000, maxPrice: 40000 },
          ],
        },
        {
          key: "entertainment",
          items: [
            { name: "Gym Membership", averagePrice: 10000, minPrice: 6000, maxPrice: 15000 },
            { name: "Movie Ticket", averagePrice: 1900, minPrice: 1500, maxPrice: 2200 },
          ],
        },
      ],
    },
    "Singapore": {
      currency: "SGD",
      source: "Static Estimates (2024)",
      categories: [
        {
          key: "rent",
          items: [
            { name: "1BR City Center", averagePrice: 3500, minPrice: 2800, maxPrice: 4500 },
            { name: "1BR Outside Center", averagePrice: 2200, minPrice: 1800, maxPrice: 2800 },
          ],
        },
        {
          key: "food",
          items: [
            { name: "Groceries (Monthly)", averagePrice: 400, minPrice: 300, maxPrice: 550 },
            { name: "Hawker Meal", averagePrice: 5, minPrice: 3.50, maxPrice: 8 },
            { name: "Coffee", averagePrice: 6, minPrice: 4, maxPrice: 8 },
          ],
        },
        {
          key: "transportation",
          items: [
            { name: "Monthly Transit Pass", averagePrice: 128, minPrice: 100, maxPrice: 150 },
            { name: "Taxi (5km)", averagePrice: 12, minPrice: 10, maxPrice: 18 },
          ],
        },
        {
          key: "utilities",
          items: [
            { name: "Electric/Gas/Water", averagePrice: 150, minPrice: 100, maxPrice: 200 },
          ],
        },
        {
          key: "internet",
          items: [
            { name: "Internet (60 Mbps)", averagePrice: 45, minPrice: 30, maxPrice: 60 },
            { name: "Mobile Plan", averagePrice: 35, minPrice: 20, maxPrice: 55 },
          ],
        },
        {
          key: "healthcare",
          items: [
            { name: "Doctor Visit", averagePrice: 80, minPrice: 50, maxPrice: 120 },
            { name: "Health Insurance (Monthly)", averagePrice: 200, minPrice: 100, maxPrice: 400 },
          ],
        },
        {
          key: "entertainment",
          items: [
            { name: "Gym Membership", averagePrice: 150, minPrice: 80, maxPrice: 250 },
            { name: "Movie Ticket", averagePrice: 14, minPrice: 10, maxPrice: 18 },
          ],
        },
      ],
    },
    // Southeast Asia
    "Bangkok": {
      currency: "THB",
      source: "Static Estimates (2024)",
      categories: [
        {
          key: "rent",
          items: [
            { name: "1BR City Center", averagePrice: 18000, minPrice: 12000, maxPrice: 30000 },
            { name: "1BR Outside Center", averagePrice: 9000, minPrice: 6000, maxPrice: 14000 },
          ],
        },
        {
          key: "food",
          items: [
            { name: "Groceries (Monthly)", averagePrice: 6000, minPrice: 4000, maxPrice: 9000 },
            { name: "Street Food Meal", averagePrice: 60, minPrice: 40, maxPrice: 100 },
            { name: "Coffee", averagePrice: 80, minPrice: 50, maxPrice: 150 },
          ],
        },
        {
          key: "transportation",
          items: [
            { name: "BTS/MRT Monthly", averagePrice: 1500, minPrice: 1000, maxPrice: 2200 },
            { name: "Grab (5km)", averagePrice: 100, minPrice: 70, maxPrice: 150 },
          ],
        },
        {
          key: "utilities",
          items: [
            { name: "Electric/Water", averagePrice: 2500, minPrice: 1500, maxPrice: 4000 },
          ],
        },
        {
          key: "internet",
          items: [
            { name: "Internet (100 Mbps)", averagePrice: 600, minPrice: 400, maxPrice: 900 },
            { name: "Mobile Plan", averagePrice: 500, minPrice: 300, maxPrice: 800 },
          ],
        },
        {
          key: "healthcare",
          items: [
            { name: "Doctor Visit", averagePrice: 800, minPrice: 500, maxPrice: 1500 },
            { name: "Health Insurance (Monthly)", averagePrice: 3000, minPrice: 1500, maxPrice: 6000 },
          ],
        },
        {
          key: "entertainment",
          items: [
            { name: "Gym Membership", averagePrice: 2000, minPrice: 1000, maxPrice: 4000 },
            { name: "Movie Ticket", averagePrice: 220, minPrice: 160, maxPrice: 300 },
          ],
        },
      ],
    },
    "Da Nang": {
      currency: "USD",  // Store in USD to avoid conversion issues
      source: "Numbeo Research (2024)",
      categories: [
        {
          key: "rent",
          items: [
            { name: "1BR City Center", averagePrice: 450, minPrice: 300, maxPrice: 700 },
            { name: "1BR Outside Center", averagePrice: 280, minPrice: 200, maxPrice: 400 },
          ],
        },
        {
          key: "food",
          items: [
            { name: "Groceries (Monthly)", averagePrice: 200, minPrice: 150, maxPrice: 300 },
            { name: "Dining Out (Monthly)", averagePrice: 80, minPrice: 40, maxPrice: 150 },
          ],
        },
        {
          key: "transportation",
          items: [
            { name: "Motorbike Rental", averagePrice: 50, minPrice: 40, maxPrice: 70 },
            { name: "Grab/Taxi (Monthly)", averagePrice: 30, minPrice: 15, maxPrice: 50 },
          ],
        },
        {
          key: "utilities",
          items: [
            { name: "Electric/Water/Cooling", averagePrice: 65, minPrice: 50, maxPrice: 100 },
          ],
        },
        {
          key: "internet",
          items: [
            { name: "Internet (High-speed)", averagePrice: 15, minPrice: 10, maxPrice: 25 },
            { name: "Mobile Plan", averagePrice: 8, minPrice: 5, maxPrice: 15 },
          ],
        },
        {
          key: "healthcare",
          items: [
            { name: "Health Insurance (Monthly)", averagePrice: 80, minPrice: 50, maxPrice: 150 },
          ],
        },
        {
          key: "entertainment",
          items: [
            { name: "Gym Membership", averagePrice: 30, minPrice: 20, maxPrice: 50 },
            { name: "Entertainment (Monthly)", averagePrice: 40, minPrice: 20, maxPrice: 80 },
          ],
        },
      ],
    },
    // Vietnam - Ho Chi Minh City (Numbeo 2024)
    "Ho Chi Minh City": {
      currency: "USD",
      source: "Numbeo Research (2024)",
      categories: [
        {
          key: "rent",
          items: [
            { name: "1BR City Center", averagePrice: 550, minPrice: 350, maxPrice: 850 },
            { name: "1BR Outside Center", averagePrice: 320, minPrice: 200, maxPrice: 500 },
          ],
        },
        {
          key: "food",
          items: [
            { name: "Groceries (Monthly)", averagePrice: 180, minPrice: 120, maxPrice: 280 },
            { name: "Dining Out (Monthly)", averagePrice: 120, minPrice: 60, maxPrice: 200 },
          ],
        },
        {
          key: "transportation",
          items: [
            { name: "Motorbike Rental", averagePrice: 60, minPrice: 40, maxPrice: 90 },
            { name: "Grab/Taxi (Monthly)", averagePrice: 50, minPrice: 25, maxPrice: 80 },
          ],
        },
        {
          key: "utilities",
          items: [
            { name: "Electric/Water/Cooling", averagePrice: 80, minPrice: 60, maxPrice: 120 },
          ],
        },
        {
          key: "internet",
          items: [
            { name: "Internet (High-speed)", averagePrice: 12, minPrice: 8, maxPrice: 20 },
            { name: "Mobile Plan", averagePrice: 10, minPrice: 5, maxPrice: 18 },
          ],
        },
        {
          key: "healthcare",
          items: [
            { name: "Health Insurance (Monthly)", averagePrice: 100, minPrice: 60, maxPrice: 180 },
          ],
        },
        {
          key: "entertainment",
          items: [
            { name: "Gym Membership", averagePrice: 35, minPrice: 25, maxPrice: 60 },
            { name: "Entertainment (Monthly)", averagePrice: 50, minPrice: 30, maxPrice: 100 },
          ],
        },
      ],
    },
    // Vietnam - Hanoi (Numbeo 2024)
    "Hanoi": {
      currency: "USD",
      source: "Numbeo Research (2024)",
      categories: [
        {
          key: "rent",
          items: [
            { name: "1BR City Center", averagePrice: 500, minPrice: 300, maxPrice: 750 },
            { name: "1BR Outside Center", averagePrice: 280, minPrice: 180, maxPrice: 420 },
          ],
        },
        {
          key: "food",
          items: [
            { name: "Groceries (Monthly)", averagePrice: 160, minPrice: 100, maxPrice: 250 },
            { name: "Dining Out (Monthly)", averagePrice: 100, minPrice: 50, maxPrice: 180 },
          ],
        },
        {
          key: "transportation",
          items: [
            { name: "Motorbike Rental", averagePrice: 50, minPrice: 35, maxPrice: 75 },
            { name: "Grab/Taxi (Monthly)", averagePrice: 40, minPrice: 20, maxPrice: 65 },
          ],
        },
        {
          key: "utilities",
          items: [
            { name: "Electric/Water/Cooling", averagePrice: 70, minPrice: 50, maxPrice: 100 },
          ],
        },
        {
          key: "internet",
          items: [
            { name: "Internet (High-speed)", averagePrice: 12, minPrice: 8, maxPrice: 18 },
            { name: "Mobile Plan", averagePrice: 8, minPrice: 5, maxPrice: 15 },
          ],
        },
        {
          key: "healthcare",
          items: [
            { name: "Health Insurance (Monthly)", averagePrice: 90, minPrice: 50, maxPrice: 160 },
          ],
        },
        {
          key: "entertainment",
          items: [
            { name: "Gym Membership", averagePrice: 30, minPrice: 20, maxPrice: 50 },
            { name: "Entertainment (Monthly)", averagePrice: 40, minPrice: 25, maxPrice: 70 },
          ],
        },
      ],
    },
    // Thailand - Chiang Mai (Numbeo 2024)
    "Chiang Mai": {
      currency: "USD",
      source: "Numbeo Research (2024)",
      categories: [
        {
          key: "rent",
          items: [
            { name: "1BR City Center", averagePrice: 380, minPrice: 250, maxPrice: 600 },
            { name: "1BR Outside Center", averagePrice: 220, minPrice: 150, maxPrice: 350 },
          ],
        },
        {
          key: "food",
          items: [
            { name: "Groceries (Monthly)", averagePrice: 180, minPrice: 120, maxPrice: 280 },
            { name: "Dining Out (Monthly)", averagePrice: 150, minPrice: 80, maxPrice: 250 },
          ],
        },
        {
          key: "transportation",
          items: [
            { name: "Motorbike Rental", averagePrice: 80, minPrice: 50, maxPrice: 120 },
            { name: "Songthaew/Grab (Monthly)", averagePrice: 40, minPrice: 20, maxPrice: 70 },
          ],
        },
        {
          key: "utilities",
          items: [
            { name: "Electric/Water/Cooling", averagePrice: 60, minPrice: 40, maxPrice: 100 },
          ],
        },
        {
          key: "internet",
          items: [
            { name: "Internet (High-speed)", averagePrice: 20, minPrice: 15, maxPrice: 30 },
            { name: "Mobile Plan", averagePrice: 15, minPrice: 10, maxPrice: 25 },
          ],
        },
        {
          key: "healthcare",
          items: [
            { name: "Health Insurance (Monthly)", averagePrice: 100, minPrice: 60, maxPrice: 180 },
          ],
        },
        {
          key: "entertainment",
          items: [
            { name: "Gym Membership", averagePrice: 35, minPrice: 25, maxPrice: 55 },
            { name: "Entertainment (Monthly)", averagePrice: 50, minPrice: 30, maxPrice: 80 },
          ],
        },
      ],
    },
    // Thailand - Koh Samui (Numbeo 2024)
    "Koh Samui": {
      currency: "USD",
      source: "Numbeo Research (2024)",
      categories: [
        {
          key: "rent",
          items: [
            { name: "1BR City Center (Chaweng)", averagePrice: 500, minPrice: 350, maxPrice: 700 },
            { name: "1BR Outside Center", averagePrice: 320, minPrice: 220, maxPrice: 450 },
          ],
        },
        {
          key: "food",
          items: [
            { name: "Groceries (Monthly)", averagePrice: 200, minPrice: 150, maxPrice: 300 },
            { name: "Dining Out (Monthly)", averagePrice: 180, minPrice: 100, maxPrice: 300 },
          ],
        },
        {
          key: "transportation",
          items: [
            { name: "Scooter Rental", averagePrice: 100, minPrice: 70, maxPrice: 140 },
            { name: "Songthaew/Taxi (Monthly)", averagePrice: 50, minPrice: 25, maxPrice: 80 },
          ],
        },
        {
          key: "utilities",
          items: [
            { name: "Electric/Water", averagePrice: 80, minPrice: 50, maxPrice: 130 },
          ],
        },
        {
          key: "internet",
          items: [
            { name: "Internet (High-speed)", averagePrice: 25, minPrice: 18, maxPrice: 40 },
            { name: "Mobile Plan", averagePrice: 15, minPrice: 8, maxPrice: 25 },
          ],
        },
        {
          key: "healthcare",
          items: [
            { name: "Health Insurance (Monthly)", averagePrice: 120, minPrice: 70, maxPrice: 200 },
          ],
        },
        {
          key: "entertainment",
          items: [
            { name: "Gym Membership", averagePrice: 45, minPrice: 30, maxPrice: 70 },
            { name: "Entertainment (Monthly)", averagePrice: 80, minPrice: 40, maxPrice: 140 },
          ],
        },
      ],
    },
    // Thailand - Phuket (Numbeo 2024)
    "Phuket": {
      currency: "USD",
      source: "Numbeo Research (2024)",
      categories: [
        {
          key: "rent",
          items: [
            { name: "1BR City Center (Patong)", averagePrice: 550, minPrice: 380, maxPrice: 800 },
            { name: "1BR Outside Tourist Areas", averagePrice: 350, minPrice: 220, maxPrice: 500 },
          ],
        },
        {
          key: "food",
          items: [
            { name: "Groceries (Monthly)", averagePrice: 220, minPrice: 160, maxPrice: 320 },
            { name: "Dining Out (Monthly)", averagePrice: 200, minPrice: 120, maxPrice: 350 },
          ],
        },
        {
          key: "transportation",
          items: [
            { name: "Scooter Rental", averagePrice: 100, minPrice: 70, maxPrice: 140 },
            { name: "Grab/Taxi (Monthly)", averagePrice: 70, minPrice: 35, maxPrice: 120 },
          ],
        },
        {
          key: "utilities",
          items: [
            { name: "Electric/Water/Cooling", averagePrice: 90, minPrice: 60, maxPrice: 140 },
          ],
        },
        {
          key: "internet",
          items: [
            { name: "Internet (High-speed)", averagePrice: 25, minPrice: 18, maxPrice: 40 },
            { name: "Mobile Plan", averagePrice: 15, minPrice: 8, maxPrice: 25 },
          ],
        },
        {
          key: "healthcare",
          items: [
            { name: "Health Insurance (Monthly)", averagePrice: 130, minPrice: 80, maxPrice: 220 },
          ],
        },
        {
          key: "entertainment",
          items: [
            { name: "Gym Membership", averagePrice: 50, minPrice: 35, maxPrice: 80 },
            { name: "Entertainment (Monthly)", averagePrice: 100, minPrice: 50, maxPrice: 180 },
          ],
        },
      ],
    },
    // Indonesia - Bali (Numbeo 2024)
    "Bali": {
      currency: "USD",
      source: "Numbeo Research (2024)",
      categories: [
        {
          key: "rent",
          items: [
            { name: "1BR Villa/Apartment", averagePrice: 500, minPrice: 300, maxPrice: 900 },
            { name: "1BR Outside Tourist Areas", averagePrice: 280, minPrice: 150, maxPrice: 450 },
          ],
        },
        {
          key: "food",
          items: [
            { name: "Groceries (Monthly)", averagePrice: 200, minPrice: 150, maxPrice: 300 },
            { name: "Dining Out (Monthly)", averagePrice: 180, minPrice: 100, maxPrice: 300 },
          ],
        },
        {
          key: "transportation",
          items: [
            { name: "Motorbike Rental", averagePrice: 70, minPrice: 50, maxPrice: 100 },
            { name: "Grab/Taxi (Monthly)", averagePrice: 60, minPrice: 30, maxPrice: 100 },
          ],
        },
        {
          key: "utilities",
          items: [
            { name: "Electric/Water", averagePrice: 50, minPrice: 30, maxPrice: 80 },
          ],
        },
        {
          key: "internet",
          items: [
            { name: "Internet (High-speed)", averagePrice: 30, minPrice: 20, maxPrice: 50 },
            { name: "Mobile Plan", averagePrice: 15, minPrice: 10, maxPrice: 25 },
          ],
        },
        {
          key: "healthcare",
          items: [
            { name: "Health Insurance (Monthly)", averagePrice: 120, minPrice: 70, maxPrice: 200 },
          ],
        },
        {
          key: "entertainment",
          items: [
            { name: "Gym/Yoga Membership", averagePrice: 50, minPrice: 30, maxPrice: 80 },
            { name: "Entertainment (Monthly)", averagePrice: 80, minPrice: 40, maxPrice: 150 },
          ],
        },
      ],
    },
    // Malaysia - Kuala Lumpur (Numbeo 2024)
    "Kuala Lumpur": {
      currency: "USD",
      source: "Numbeo Research (2024)",
      categories: [
        {
          key: "rent",
          items: [
            { name: "1BR City Center", averagePrice: 550, minPrice: 400, maxPrice: 800 },
            { name: "1BR Outside Center", averagePrice: 320, minPrice: 220, maxPrice: 480 },
          ],
        },
        {
          key: "food",
          items: [
            { name: "Groceries (Monthly)", averagePrice: 200, minPrice: 150, maxPrice: 300 },
            { name: "Dining Out (Monthly)", averagePrice: 150, minPrice: 80, maxPrice: 250 },
          ],
        },
        {
          key: "transportation",
          items: [
            { name: "Metro/LRT Pass", averagePrice: 50, minPrice: 35, maxPrice: 70 },
            { name: "Grab/Taxi (Monthly)", averagePrice: 80, minPrice: 40, maxPrice: 130 },
          ],
        },
        {
          key: "utilities",
          items: [
            { name: "Electric/Water/Cooling", averagePrice: 60, minPrice: 40, maxPrice: 90 },
          ],
        },
        {
          key: "internet",
          items: [
            { name: "Internet (High-speed)", averagePrice: 30, minPrice: 20, maxPrice: 45 },
            { name: "Mobile Plan", averagePrice: 20, minPrice: 12, maxPrice: 35 },
          ],
        },
        {
          key: "healthcare",
          items: [
            { name: "Health Insurance (Monthly)", averagePrice: 80, minPrice: 50, maxPrice: 150 },
          ],
        },
        {
          key: "entertainment",
          items: [
            { name: "Gym Membership", averagePrice: 40, minPrice: 25, maxPrice: 60 },
            { name: "Entertainment (Monthly)", averagePrice: 60, minPrice: 35, maxPrice: 100 },
          ],
        },
      ],
    },
    // Argentina - Buenos Aires (Numbeo 2024)
    "Buenos Aires": {
      currency: "USD",
      source: "Numbeo Research (2024)",
      categories: [
        {
          key: "rent",
          items: [
            { name: "1BR City Center", averagePrice: 450, minPrice: 300, maxPrice: 700 },
            { name: "1BR Outside Center", averagePrice: 280, minPrice: 180, maxPrice: 420 },
          ],
        },
        {
          key: "food",
          items: [
            { name: "Groceries (Monthly)", averagePrice: 180, minPrice: 120, maxPrice: 280 },
            { name: "Dining Out (Monthly)", averagePrice: 120, minPrice: 60, maxPrice: 200 },
          ],
        },
        {
          key: "transportation",
          items: [
            { name: "Metro/Bus Pass", averagePrice: 15, minPrice: 10, maxPrice: 25 },
            { name: "Taxi/Uber (Monthly)", averagePrice: 60, minPrice: 30, maxPrice: 100 },
          ],
        },
        {
          key: "utilities",
          items: [
            { name: "Electric/Gas/Water", averagePrice: 40, minPrice: 25, maxPrice: 70 },
          ],
        },
        {
          key: "internet",
          items: [
            { name: "Internet (High-speed)", averagePrice: 25, minPrice: 18, maxPrice: 40 },
            { name: "Mobile Plan", averagePrice: 15, minPrice: 10, maxPrice: 25 },
          ],
        },
        {
          key: "healthcare",
          items: [
            { name: "Health Insurance (Monthly)", averagePrice: 80, minPrice: 50, maxPrice: 150 },
          ],
        },
        {
          key: "entertainment",
          items: [
            { name: "Gym Membership", averagePrice: 30, minPrice: 20, maxPrice: 50 },
            { name: "Entertainment (Monthly)", averagePrice: 50, minPrice: 30, maxPrice: 80 },
          ],
        },
      ],
    },
    // Taiwan
    "Taipei": {
      currency: "TWD",
      source: "Static Estimates (2024)",
      categories: [
        {
          key: "rent",
          items: [
            { name: "1BR City Center", averagePrice: 28000, minPrice: 20000, maxPrice: 40000 },
            { name: "1BR Outside Center", averagePrice: 16000, minPrice: 12000, maxPrice: 22000 },
          ],
        },
        {
          key: "food",
          items: [
            { name: "Groceries (Monthly)", averagePrice: 8000, minPrice: 6000, maxPrice: 12000 },
            { name: "Local Restaurant", averagePrice: 150, minPrice: 80, maxPrice: 250 },
            { name: "Coffee", averagePrice: 120, minPrice: 80, maxPrice: 180 },
          ],
        },
        {
          key: "transportation",
          items: [
            { name: "MRT Monthly Pass", averagePrice: 1500, minPrice: 1200, maxPrice: 2000 },
            { name: "Taxi (5km)", averagePrice: 200, minPrice: 150, maxPrice: 280 },
          ],
        },
        {
          key: "utilities",
          items: [
            { name: "Electric/Gas/Water", averagePrice: 2500, minPrice: 1500, maxPrice: 4000 },
          ],
        },
        {
          key: "internet",
          items: [
            { name: "Internet (100 Mbps)", averagePrice: 700, minPrice: 500, maxPrice: 1000 },
            { name: "Mobile Plan", averagePrice: 500, minPrice: 300, maxPrice: 800 },
          ],
        },
        {
          key: "healthcare",
          items: [
            { name: "Doctor Visit (NHI)", averagePrice: 500, minPrice: 300, maxPrice: 800 },
            { name: "NHI Premium (Monthly)", averagePrice: 1500, minPrice: 1000, maxPrice: 2500 },
          ],
        },
        {
          key: "entertainment",
          items: [
            { name: "Gym Membership", averagePrice: 1800, minPrice: 1000, maxPrice: 3000 },
            { name: "Movie Ticket", averagePrice: 300, minPrice: 250, maxPrice: 400 },
          ],
        },
      ],
    },
    // South Korea - Busan (Numbeo 2024) - 12% cheaper than Seoul
    "Busan": {
      currency: "USD",
      source: "Numbeo Research (2024)",
      categories: [
        {
          key: "rent",
          items: [
            { name: "1BR City Center", averagePrice: 550, minPrice: 400, maxPrice: 750 },
            { name: "1BR Outside Center", averagePrice: 380, minPrice: 280, maxPrice: 520 },
          ],
        },
        {
          key: "food",
          items: [
            { name: "Groceries (Monthly)", averagePrice: 280, minPrice: 180, maxPrice: 400 },
            { name: "Dining Out (Monthly)", averagePrice: 180, minPrice: 100, maxPrice: 300 },
          ],
        },
        {
          key: "transportation",
          items: [
            { name: "Metro/Bus Pass", averagePrice: 45, minPrice: 35, maxPrice: 60 },
            { name: "Taxi (Monthly est.)", averagePrice: 50, minPrice: 25, maxPrice: 85 },
          ],
        },
        {
          key: "utilities",
          items: [
            { name: "Electric/Gas/Water", averagePrice: 120, minPrice: 80, maxPrice: 170 },
          ],
        },
        {
          key: "internet",
          items: [
            { name: "Internet (100 Mbps)", averagePrice: 25, minPrice: 18, maxPrice: 38 },
            { name: "Mobile Plan", averagePrice: 40, minPrice: 25, maxPrice: 60 },
          ],
        },
        {
          key: "healthcare",
          items: [
            { name: "NHIS Premium (Monthly)", averagePrice: 100, minPrice: 70, maxPrice: 160 },
          ],
        },
        {
          key: "entertainment",
          items: [
            { name: "Gym Membership", averagePrice: 55, minPrice: 35, maxPrice: 90 },
            { name: "Entertainment (Monthly)", averagePrice: 60, minPrice: 35, maxPrice: 100 },
          ],
        },
      ],
    },
    "Seoul": {
      currency: "USD",  // Store in USD for accuracy
      source: "Numbeo Research (2024)",
      categories: [
        {
          key: "rent",
          items: [
            { name: "1BR City Center", averagePrice: 950, minPrice: 700, maxPrice: 1400 },
            { name: "1BR Outside Center", averagePrice: 600, minPrice: 450, maxPrice: 850 },
          ],
        },
        {
          key: "food",
          items: [
            { name: "Groceries (Monthly)", averagePrice: 300, minPrice: 200, maxPrice: 450 },
            { name: "Dining Out (Monthly)", averagePrice: 200, minPrice: 100, maxPrice: 350 },
          ],
        },
        {
          key: "transportation",
          items: [
            { name: "Metro/Bus Pass", averagePrice: 55, minPrice: 40, maxPrice: 75 },
            { name: "Taxi (Monthly est.)", averagePrice: 60, minPrice: 30, maxPrice: 100 },
          ],
        },
        {
          key: "utilities",
          items: [
            { name: "Electric/Gas/Water", averagePrice: 130, minPrice: 100, maxPrice: 180 },
          ],
        },
        {
          key: "internet",
          items: [
            { name: "Internet (High-speed)", averagePrice: 30, minPrice: 25, maxPrice: 45 },
            { name: "Mobile Plan", averagePrice: 45, minPrice: 30, maxPrice: 70 },
          ],
        },
        {
          key: "healthcare",
          items: [
            { name: "NHIS Premium (Monthly)", averagePrice: 110, minPrice: 70, maxPrice: 180 },
          ],
        },
        {
          key: "entertainment",
          items: [
            { name: "Gym Membership", averagePrice: 55, minPrice: 40, maxPrice: 80 },
            { name: "Entertainment (Monthly)", averagePrice: 80, minPrice: 50, maxPrice: 120 },
          ],
        },
      ],
    },
    // Africa
    "Nairobi": {
      currency: "KES",
      source: "Static Estimates (2024)",
      categories: [
        {
          key: "rent",
          items: [
            { name: "1BR City Center", averagePrice: 55000, minPrice: 35000, maxPrice: 85000 },
            { name: "1BR Outside Center", averagePrice: 30000, minPrice: 20000, maxPrice: 45000 },
          ],
        },
        {
          key: "food",
          items: [
            { name: "Groceries (Monthly)", averagePrice: 15000, minPrice: 10000, maxPrice: 25000 },
            { name: "Local Restaurant", averagePrice: 500, minPrice: 300, maxPrice: 800 },
            { name: "Coffee", averagePrice: 250, minPrice: 150, maxPrice: 400 },
          ],
        },
        {
          key: "transportation",
          items: [
            { name: "Matatu Monthly", averagePrice: 4000, minPrice: 2500, maxPrice: 6000 },
            { name: "Uber (5km)", averagePrice: 400, minPrice: 250, maxPrice: 600 },
          ],
        },
        {
          key: "utilities",
          items: [
            { name: "Electric/Water", averagePrice: 8000, minPrice: 5000, maxPrice: 12000 },
          ],
        },
        {
          key: "internet",
          items: [
            { name: "Internet (50 Mbps)", averagePrice: 4500, minPrice: 3000, maxPrice: 7000 },
            { name: "Mobile Data", averagePrice: 2000, minPrice: 1000, maxPrice: 4000 },
          ],
        },
        {
          key: "healthcare",
          items: [
            { name: "Doctor Visit", averagePrice: 3000, minPrice: 1500, maxPrice: 5000 },
            { name: "Health Insurance (Monthly)", averagePrice: 8000, minPrice: 4000, maxPrice: 15000 },
          ],
        },
        {
          key: "entertainment",
          items: [
            { name: "Gym Membership", averagePrice: 5000, minPrice: 2500, maxPrice: 10000 },
            { name: "Movie Ticket", averagePrice: 800, minPrice: 500, maxPrice: 1200 },
          ],
        },
      ],
    },
    "Cape Town": {
      currency: "ZAR",
      source: "Static Estimates (2024)",
      categories: [
        {
          key: "rent",
          items: [
            { name: "1BR City Center", averagePrice: 14000, minPrice: 10000, maxPrice: 20000 },
            { name: "1BR Outside Center", averagePrice: 8000, minPrice: 5500, maxPrice: 12000 },
          ],
        },
        {
          key: "food",
          items: [
            { name: "Groceries (Monthly)", averagePrice: 3500, minPrice: 2500, maxPrice: 5000 },
            { name: "Restaurant Meal", averagePrice: 180, minPrice: 100, maxPrice: 300 },
            { name: "Coffee", averagePrice: 40, minPrice: 30, maxPrice: 60 },
          ],
        },
        {
          key: "transportation",
          items: [
            { name: "MyCiti Monthly", averagePrice: 800, minPrice: 500, maxPrice: 1200 },
            { name: "Uber (5km)", averagePrice: 80, minPrice: 50, maxPrice: 120 },
          ],
        },
        {
          key: "utilities",
          items: [
            { name: "Electric/Water", averagePrice: 1800, minPrice: 1200, maxPrice: 2800 },
          ],
        },
        {
          key: "internet",
          items: [
            { name: "Fibre (100 Mbps)", averagePrice: 1000, minPrice: 700, maxPrice: 1500 },
            { name: "Mobile Data", averagePrice: 500, minPrice: 300, maxPrice: 800 },
          ],
        },
        {
          key: "healthcare",
          items: [
            { name: "Doctor Visit", averagePrice: 800, minPrice: 500, maxPrice: 1200 },
            { name: "Medical Aid (Monthly)", averagePrice: 2500, minPrice: 1500, maxPrice: 5000 },
          ],
        },
        {
          key: "entertainment",
          items: [
            { name: "Gym Membership", averagePrice: 700, minPrice: 400, maxPrice: 1200 },
            { name: "Movie Ticket", averagePrice: 120, minPrice: 80, maxPrice: 160 },
          ],
        },
      ],
    },
    // Europe
    "Lisbon": {
      currency: "EUR",
      source: "Static Estimates (2024)",
      categories: [
        {
          key: "rent",
          items: [
            { name: "1BR City Center", averagePrice: 1200, minPrice: 900, maxPrice: 1600 },
            { name: "1BR Outside Center", averagePrice: 750, minPrice: 550, maxPrice: 1000 },
          ],
        },
        {
          key: "food",
          items: [
            { name: "Groceries (Monthly)", averagePrice: 280, minPrice: 200, maxPrice: 400 },
            { name: "Restaurant Meal", averagePrice: 12, minPrice: 8, maxPrice: 18 },
            { name: "Coffee", averagePrice: 1.50, minPrice: 1, maxPrice: 2.50 },
          ],
        },
        {
          key: "transportation",
          items: [
            { name: "Metro Monthly Pass", averagePrice: 45, minPrice: 40, maxPrice: 55 },
            { name: "Taxi (5km)", averagePrice: 10, minPrice: 7, maxPrice: 15 },
          ],
        },
        {
          key: "utilities",
          items: [
            { name: "Electric/Gas/Water", averagePrice: 120, minPrice: 80, maxPrice: 180 },
          ],
        },
        {
          key: "internet",
          items: [
            { name: "Internet (100 Mbps)", averagePrice: 35, minPrice: 25, maxPrice: 50 },
            { name: "Mobile Plan", averagePrice: 20, minPrice: 12, maxPrice: 35 },
          ],
        },
        {
          key: "healthcare",
          items: [
            { name: "Doctor Visit", averagePrice: 50, minPrice: 30, maxPrice: 80 },
            { name: "Private Insurance (Monthly)", averagePrice: 80, minPrice: 40, maxPrice: 150 },
          ],
        },
        {
          key: "entertainment",
          items: [
            { name: "Gym Membership", averagePrice: 40, minPrice: 25, maxPrice: 70 },
            { name: "Movie Ticket", averagePrice: 8, minPrice: 6, maxPrice: 12 },
          ],
        },
      ],
    },
    "Berlin": {
      currency: "EUR",
      source: "Static Estimates (2024)",
      categories: [
        {
          key: "rent",
          items: [
            { name: "1BR City Center", averagePrice: 1400, minPrice: 1100, maxPrice: 1900 },
            { name: "1BR Outside Center", averagePrice: 900, minPrice: 700, maxPrice: 1200 },
          ],
        },
        {
          key: "food",
          items: [
            { name: "Groceries (Monthly)", averagePrice: 300, minPrice: 220, maxPrice: 420 },
            { name: "Restaurant Meal", averagePrice: 14, minPrice: 10, maxPrice: 22 },
            { name: "Coffee", averagePrice: 3.50, minPrice: 2.50, maxPrice: 5 },
          ],
        },
        {
          key: "transportation",
          items: [
            { name: "BVG Monthly Pass", averagePrice: 86, minPrice: 86, maxPrice: 86 },
            { name: "Taxi (5km)", averagePrice: 15, minPrice: 12, maxPrice: 20 },
          ],
        },
        {
          key: "utilities",
          items: [
            { name: "Electric/Gas/Water", averagePrice: 200, minPrice: 150, maxPrice: 280 },
          ],
        },
        {
          key: "internet",
          items: [
            { name: "Internet (100 Mbps)", averagePrice: 35, minPrice: 25, maxPrice: 50 },
            { name: "Mobile Plan", averagePrice: 25, minPrice: 15, maxPrice: 40 },
          ],
        },
        {
          key: "healthcare",
          items: [
            { name: "Doctor Visit", averagePrice: 30, minPrice: 0, maxPrice: 80 },
            { name: "Public Insurance (Monthly)", averagePrice: 200, minPrice: 150, maxPrice: 350 },
          ],
        },
        {
          key: "entertainment",
          items: [
            { name: "Gym Membership", averagePrice: 35, minPrice: 20, maxPrice: 60 },
            { name: "Movie Ticket", averagePrice: 12, minPrice: 9, maxPrice: 16 },
          ],
        },
      ],
    },
    // Latin America  
    "Mexico City": {
      currency: "MXN",
      source: "Static Estimates (2024)",
      categories: [
        {
          key: "rent",
          items: [
            { name: "1BR City Center", averagePrice: 18000, minPrice: 12000, maxPrice: 28000 },
            { name: "1BR Outside Center", averagePrice: 10000, minPrice: 7000, maxPrice: 15000 },
          ],
        },
        {
          key: "food",
          items: [
            { name: "Groceries (Monthly)", averagePrice: 4500, minPrice: 3000, maxPrice: 7000 },
            { name: "Taqueria Meal", averagePrice: 80, minPrice: 50, maxPrice: 150 },
            { name: "Coffee", averagePrice: 60, minPrice: 40, maxPrice: 100 },
          ],
        },
        {
          key: "transportation",
          items: [
            { name: "Metro (50 rides)", averagePrice: 250, minPrice: 250, maxPrice: 250 },
            { name: "Uber (5km)", averagePrice: 80, minPrice: 50, maxPrice: 120 },
          ],
        },
        {
          key: "utilities",
          items: [
            { name: "Electric/Gas/Water", averagePrice: 1500, minPrice: 1000, maxPrice: 2500 },
          ],
        },
        {
          key: "internet",
          items: [
            { name: "Internet (100 Mbps)", averagePrice: 550, minPrice: 400, maxPrice: 800 },
            { name: "Mobile Plan", averagePrice: 400, minPrice: 250, maxPrice: 600 },
          ],
        },
        {
          key: "healthcare",
          items: [
            { name: "Doctor Visit", averagePrice: 800, minPrice: 400, maxPrice: 1500 },
            { name: "Private Insurance (Monthly)", averagePrice: 2500, minPrice: 1200, maxPrice: 5000 },
          ],
        },
        {
          key: "entertainment",
          items: [
            { name: "Gym Membership", averagePrice: 800, minPrice: 400, maxPrice: 1500 },
            { name: "Movie Ticket", averagePrice: 90, minPrice: 60, maxPrice: 140 },
          ],
        },
      ],
    },
    "Medellin": {
      currency: "COP",
      source: "Static Estimates (2024)",
      categories: [
        {
          key: "rent",
          items: [
            { name: "1BR City Center", averagePrice: 2200000, minPrice: 1500000, maxPrice: 3500000 },
            { name: "1BR Outside Center", averagePrice: 1200000, minPrice: 800000, maxPrice: 1800000 },
          ],
        },
        {
          key: "food",
          items: [
            { name: "Groceries (Monthly)", averagePrice: 600000, minPrice: 400000, maxPrice: 900000 },
            { name: "Local Restaurant", averagePrice: 18000, minPrice: 12000, maxPrice: 30000 },
            { name: "Coffee", averagePrice: 6000, minPrice: 4000, maxPrice: 10000 },
          ],
        },
        {
          key: "transportation",
          items: [
            { name: "Metro Monthly", averagePrice: 120000, minPrice: 100000, maxPrice: 150000 },
            { name: "Uber (5km)", averagePrice: 12000, minPrice: 8000, maxPrice: 18000 },
          ],
        },
        {
          key: "utilities",
          items: [
            { name: "Electric/Gas/Water", averagePrice: 250000, minPrice: 150000, maxPrice: 400000 },
          ],
        },
        {
          key: "internet",
          items: [
            { name: "Internet (100 Mbps)", averagePrice: 90000, minPrice: 60000, maxPrice: 130000 },
            { name: "Mobile Plan", averagePrice: 50000, minPrice: 30000, maxPrice: 80000 },
          ],
        },
        {
          key: "healthcare",
          items: [
            { name: "Doctor Visit", averagePrice: 100000, minPrice: 50000, maxPrice: 180000 },
            { name: "Private Insurance (Monthly)", averagePrice: 300000, minPrice: 150000, maxPrice: 600000 },
          ],
        },
        {
          key: "entertainment",
          items: [
            { name: "Gym Membership", averagePrice: 120000, minPrice: 70000, maxPrice: 200000 },
            { name: "Movie Ticket", averagePrice: 18000, minPrice: 12000, maxPrice: 25000 },
          ],
        },
      ],
    },
  };

  const defaultData = {
    currency: "USD",
    source: "Static Estimates (2024)",
    categories: [
      {
        key: "rent",
        items: [
          { name: "1BR City Center", averagePrice: 1500, minPrice: 1000, maxPrice: 2200 },
          { name: "1BR Outside Center", averagePrice: 1000, minPrice: 700, maxPrice: 1400 },
        ],
      },
      {
        key: "food",
        items: [
          { name: "Groceries (Monthly)", averagePrice: 350, minPrice: 250, maxPrice: 500 },
          { name: "Restaurant Meal", averagePrice: 15, minPrice: 10, maxPrice: 25 },
          { name: "Coffee", averagePrice: 4.50, minPrice: 3, maxPrice: 6 },
        ],
      },
      {
        key: "transportation",
        items: [
          { name: "Monthly Transit Pass", averagePrice: 70, minPrice: 50, maxPrice: 100 },
          { name: "Taxi (5km)", averagePrice: 12, minPrice: 8, maxPrice: 18 },
        ],
      },
      {
        key: "utilities",
        items: [
          { name: "Electric/Gas/Water", averagePrice: 150, minPrice: 100, maxPrice: 200 },
        ],
      },
      {
        key: "internet",
        items: [
          { name: "Internet (60 Mbps)", averagePrice: 55, minPrice: 40, maxPrice: 80 },
          { name: "Mobile Plan", averagePrice: 45, minPrice: 25, maxPrice: 70 },
        ],
      },
      {
        key: "healthcare",
        items: [
          { name: "Doctor Visit", averagePrice: 100, minPrice: 60, maxPrice: 150 },
          { name: "Health Insurance (Monthly)", averagePrice: 300, minPrice: 150, maxPrice: 500 },
        ],
      },
      {
        key: "entertainment",
        items: [
          { name: "Gym Membership", averagePrice: 50, minPrice: 30, maxPrice: 80 },
          { name: "Movie Ticket", averagePrice: 12, minPrice: 8, maxPrice: 16 },
        ],
      },
    ],
  };

  return cityData[cityName] || defaultData;
}

export async function getApiUsageStats(): Promise<{
  currentMonth: string;
  callCount: number;
  estimatedCost: number;
  budgetRemaining: number;
  percentUsed: number;
}> {
  const monthYear = new Date().toISOString().slice(0, 7);
  
  const usage = await db
    .select()
    .from(apiUsageTracking)
    .where(
      and(
        eq(apiUsageTracking.apiName, "cost_of_living"),
        eq(apiUsageTracking.monthYear, monthYear)
      )
    );

  const callCount = usage[0]?.callCount || 0;
  const estimatedCost = callCount * COST_PER_API_CALL;
  
  return {
    currentMonth: monthYear,
    callCount,
    estimatedCost,
    budgetRemaining: Math.max(0, MONTHLY_API_BUDGET - estimatedCost),
    percentUsed: (estimatedCost / MONTHLY_API_BUDGET) * 100,
  };
}
