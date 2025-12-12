import { db } from "../db";
import { costOfLivingCache, apiUsageTracking } from "@shared/schema";
import { eq, and, gt } from "drizzle-orm";
import { convertCurrency } from "./currencyService";
import { 
  validateAgainstBaseline, 
  getConfidenceInfo, 
  generateRegionalEstimate,
  type ConfidenceLevel,
  type DataQualityInfo
} from "./dataQuality";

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
  confidence: ConfidenceLevel;
  confidenceScore: number;
  confidenceMethod: 'curated' | 'validated_api' | 'regional_estimate' | 'default';
  confidenceNote?: string;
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
  // Southeast Asia
  "Da Nang", "Ho Chi Minh City", "Hanoi", "Bangkok", "Chiang Mai", "Koh Samui", "Phuket",
  "Singapore", "Kuala Lumpur", "Bali", "Jakarta",
  // East Asia
  "Seoul", "Busan", "Taipei", "Tokyo", "Osaka", "Hong Kong", "Shanghai", "Beijing",
  // South Asia
  "Mumbai", "Delhi", "Bangalore",
  // Middle East
  "Dubai", "Tel Aviv",
  // Africa
  "Nairobi", "Cape Town", "Lagos", "Cairo", "Johannesburg",
  // Europe
  "Lisbon", "Berlin", "London", "Paris", "Amsterdam", "Barcelona", "Madrid", "Rome",
  "Milan", "Vienna", "Prague", "Dublin", "Nice", "Munich", "Zurich",
  // Americas
  "New York", "San Francisco", "Los Angeles", "Miami", "Chicago", "Seattle", "Austin",
  "Denver", "Washington DC", "Boston", "Mexico City", "Medellin", "Buenos Aires",
  "Sao Paulo", "Bogota", "Lima",
  // Oceania
  "Sydney", "Melbourne", "Auckland"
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
        // Validate API data against regional baseline before accepting
        const formattedForValidation = await formatCostDataForValidation(liveData, targetCurrency);
        const validationResult = validateAgainstBaseline(formattedForValidation, cityName, country);
        
        if (validationResult.isValid) {
          // API data passes validation - cache and use it
          await cacheCostData(liveData, cityName, country);
          await incrementApiUsage();
          return formatCostDataWithValidation(liveData, cityName, country, targetCurrency, true, validationResult);
        } else {
          // API data rejected - log and fall back to regional estimate
          console.log(`API data rejected for ${cityName}: ${validationResult.validationNotes}`);
        }
      }
    } catch (error) {
      console.error("Error fetching live cost data:", error);
    }
  }

  // Try static data first
  const staticData = getStaticCostData(cityName, country);
  if (staticData.source !== "Default Estimates") {
    return formatCostData(staticData, cityName, country, targetCurrency, false);
  }
  
  // Fall back to regional estimate for unknown cities
  const regionalEstimate = generateRegionalEstimate(cityName, country);
  return formatCostDataWithQuality(regionalEstimate, cityName, country, targetCurrency);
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

  // Determine confidence based on source
  const cachedSource = cachedData[0]?.source || "Cached Data";
  const qualityInfo = getConfidenceInfo(cachedSource);
  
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
    source: cachedSource,
    lastUpdated: cachedData[0]?.fetchedAt || new Date(),
    isLiveData,
    confidence: qualityInfo.confidence,
    confidenceScore: qualityInfo.confidenceScore,
    confidenceMethod: qualityInfo.method,
    confidenceNote: qualityInfo.validationNotes,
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

  // Determine confidence based on source
  const qualityInfo = getConfidenceInfo(data.source);
  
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
    confidence: qualityInfo.confidence,
    confidenceScore: qualityInfo.confidenceScore,
    confidenceMethod: qualityInfo.method,
    confidenceNote: qualityInfo.validationNotes,
  };
}

// Format data for validation against baseline
async function formatCostDataForValidation(
  data: any,
  targetCurrency: string
): Promise<{ totalMonthlyCost: number; categories: Array<{ category: string; averageCost: number }> }> {
  let totalMonthlyCost = 0;
  const categoryCosts: Array<{ category: string; averageCost: number }> = [];
  const baseCurrency = data.currency || "USD";
  
  for (const cat of data.categories) {
    let categoryTotal = 0;
    for (const item of cat.items) {
      let avgPrice = item.averagePrice;
      if (baseCurrency !== targetCurrency) {
        avgPrice = await convertCurrency(avgPrice, baseCurrency, targetCurrency);
      }
      categoryTotal += avgPrice;
    }
    totalMonthlyCost += categoryTotal;
    categoryCosts.push({ category: cat.key, averageCost: categoryTotal });
  }
  
  return { totalMonthlyCost, categories: categoryCosts };
}

// Format cost data with validation result for confidence scoring
async function formatCostDataWithValidation(
  data: any,
  cityName: string,
  country: string,
  targetCurrency: string,
  isLiveData: boolean,
  validationResult: { isValid: boolean; deviationPct: number; validationNotes: string }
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

  // Get confidence based on validation result
  const qualityInfo = getConfidenceInfo(data.source, validationResult);
  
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
    confidence: qualityInfo.confidence,
    confidenceScore: qualityInfo.confidenceScore,
    confidenceMethod: qualityInfo.method,
    confidenceNote: qualityInfo.validationNotes,
  };
}

// Format regional estimate data with quality info
async function formatCostDataWithQuality(
  data: {
    currency: string;
    source: string;
    categories: Array<{
      key: string;
      items: Array<{ name: string; averagePrice: number; minPrice: number; maxPrice: number }>;
    }>;
    qualityInfo: { confidence: any; confidenceScore: number; source: string; method: any; validationNotes?: string };
  },
  cityName: string,
  country: string,
  targetCurrency: string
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
      label: COST_CATEGORIES.find(c => c.key === cat.key)?.label || cat.key,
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
    costTrendPct: getCostTrend(cityName, country),
    source: data.qualityInfo.source,
    lastUpdated: new Date(),
    isLiveData: false,
    confidence: data.qualityInfo.confidence,
    confidenceScore: data.qualityInfo.confidenceScore,
    confidenceMethod: data.qualityInfo.method,
    confidenceNote: data.qualityInfo.validationNotes,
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
    
    // Stable (0-3% annual)
    "Tokyo": 2.5,       // Yen weakness offsetting
    "Osaka": 2.3,       // Similar to Tokyo
    "Seoul": 2.2,       // Relatively stable
    "Taipei": 1.8,      // Low inflation
    "Da Nang": 2.0,     // Steady growth
    "Busan": 1.5,       // Cheaper than Seoul
    "San Francisco": 1.2, // Tech downturn impact
    "New York": 2.8,    // Always expensive
    "Los Angeles": 2.5, // Housing market cooling
    "Chicago": 2.0,     // Stable midwest
    "Seattle": 2.2,     // Tech hub moderation
    "Boston": 2.6,      // Education hub
    "Washington DC": 2.4, // Government stability
    "Denver": 2.8,      // Growing popularity
    "London": 2.5,      // Post-Brexit stabilization
    "Paris": 2.8,       // Slight increase
    "Amsterdam": 3.0,   // Housing pressure
    "Barcelona": 2.5,   // Tourism recovery
    "Madrid": 2.2,      // Stable economy
    "Rome": 1.8,        // Low growth
    "Milan": 2.5,       // Fashion/finance hub
    "Vienna": 2.0,      // Stable central Europe
    "Prague": 2.8,      // Digital nomad growth
    "Dublin": 3.0,      // Tech hub pressure
    "Munich": 2.8,      // Strong economy
    "Zurich": 1.5,      // Already expensive
    "Hong Kong": 1.0,   // Political uncertainty
    "Shanghai": 1.5,    // Economic slowdown
    "Beijing": 1.2,     // Similar to Shanghai
    "Mumbai": 2.5,      // Growing tech hub
    "Delhi": 2.2,       // Development growth
    "Bangalore": 3.0,   // Tech boom
    "Jakarta": 2.8,     // Development growth
    "Melbourne": 2.2,   // Similar to Sydney
    "Auckland": 2.0,    // Housing stabilization
    "Nice": 2.5,        // Riviera prices
    "Tel Aviv": 3.2,    // Tech hub growth
    "Sao Paulo": 2.0,   // Currency stability
    "Bogota": 2.5,      // Digital nomad growth
    "Lima": 2.2,        // Steady growth
    
    // Decreasing or flat (-3% to 0%)
    "Nairobi": -0.5,    // Currency volatility
    "Cape Town": -1.2,  // Rand weakness
    "Johannesburg": -0.8, // Similar to Cape Town
    "Lagos": 1.5,       // Currency adjusted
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
    // USA - New York (Numbeo 2024)
    "New York": {
      currency: "USD",
      source: "Numbeo Research (2024)",
      categories: [
        { key: "rent", items: [
          { name: "1BR City Center", averagePrice: 3800, minPrice: 2800, maxPrice: 4500 },
          { name: "1BR Outside Center", averagePrice: 2600, minPrice: 2000, maxPrice: 3200 },
        ]},
        { key: "food", items: [
          { name: "Groceries (Monthly)", averagePrice: 450, minPrice: 350, maxPrice: 600 },
          { name: "Dining Out (Monthly)", averagePrice: 400, minPrice: 200, maxPrice: 700 },
        ]},
        { key: "transportation", items: [
          { name: "Metro Pass", averagePrice: 132, minPrice: 127, maxPrice: 140 },
          { name: "Taxi/Uber (Monthly)", averagePrice: 150, minPrice: 80, maxPrice: 300 },
        ]},
        { key: "utilities", items: [
          { name: "Electric/Gas/Water", averagePrice: 180, minPrice: 130, maxPrice: 250 },
        ]},
        { key: "internet", items: [
          { name: "Internet (High-speed)", averagePrice: 70, minPrice: 50, maxPrice: 100 },
          { name: "Mobile Plan", averagePrice: 80, minPrice: 50, maxPrice: 120 },
        ]},
        { key: "healthcare", items: [
          { name: "Health Insurance (Monthly)", averagePrice: 450, minPrice: 300, maxPrice: 700 },
        ]},
        { key: "entertainment", items: [
          { name: "Gym Membership", averagePrice: 100, minPrice: 60, maxPrice: 180 },
          { name: "Entertainment (Monthly)", averagePrice: 200, minPrice: 100, maxPrice: 400 },
        ]},
      ],
    },
    // USA - Los Angeles (Numbeo 2024)
    "Los Angeles": {
      currency: "USD",
      source: "Numbeo Research (2024)",
      categories: [
        { key: "rent", items: [
          { name: "1BR City Center", averagePrice: 2600, minPrice: 2000, maxPrice: 3400 },
          { name: "1BR Outside Center", averagePrice: 1900, minPrice: 1400, maxPrice: 2500 },
        ]},
        { key: "food", items: [
          { name: "Groceries (Monthly)", averagePrice: 400, minPrice: 300, maxPrice: 520 },
          { name: "Dining Out (Monthly)", averagePrice: 350, minPrice: 180, maxPrice: 550 },
        ]},
        { key: "transportation", items: [
          { name: "Transit Pass", averagePrice: 100, minPrice: 80, maxPrice: 125 },
          { name: "Gas/Uber (Monthly)", averagePrice: 250, minPrice: 150, maxPrice: 400 },
        ]},
        { key: "utilities", items: [
          { name: "Electric/Gas/Water", averagePrice: 150, minPrice: 100, maxPrice: 220 },
        ]},
        { key: "internet", items: [
          { name: "Internet (High-speed)", averagePrice: 65, minPrice: 45, maxPrice: 90 },
          { name: "Mobile Plan", averagePrice: 70, minPrice: 45, maxPrice: 100 },
        ]},
        { key: "healthcare", items: [
          { name: "Health Insurance (Monthly)", averagePrice: 450, minPrice: 300, maxPrice: 650 },
        ]},
        { key: "entertainment", items: [
          { name: "Gym Membership", averagePrice: 70, minPrice: 40, maxPrice: 120 },
          { name: "Entertainment (Monthly)", averagePrice: 180, minPrice: 100, maxPrice: 300 },
        ]},
      ],
    },
    // USA - Miami (Numbeo 2024)
    "Miami": {
      currency: "USD",
      source: "Numbeo Research (2024)",
      categories: [
        { key: "rent", items: [
          { name: "1BR City Center", averagePrice: 2800, minPrice: 2200, maxPrice: 3600 },
          { name: "1BR Outside Center", averagePrice: 2000, minPrice: 1500, maxPrice: 2600 },
        ]},
        { key: "food", items: [
          { name: "Groceries (Monthly)", averagePrice: 380, minPrice: 280, maxPrice: 500 },
          { name: "Dining Out (Monthly)", averagePrice: 350, minPrice: 180, maxPrice: 550 },
        ]},
        { key: "transportation", items: [
          { name: "Transit Pass", averagePrice: 112, minPrice: 100, maxPrice: 130 },
          { name: "Gas/Uber (Monthly)", averagePrice: 200, minPrice: 120, maxPrice: 350 },
        ]},
        { key: "utilities", items: [
          { name: "Electric/AC/Water", averagePrice: 180, minPrice: 130, maxPrice: 260 },
        ]},
        { key: "internet", items: [
          { name: "Internet (High-speed)", averagePrice: 60, minPrice: 40, maxPrice: 85 },
          { name: "Mobile Plan", averagePrice: 70, minPrice: 45, maxPrice: 100 },
        ]},
        { key: "healthcare", items: [
          { name: "Health Insurance (Monthly)", averagePrice: 400, minPrice: 280, maxPrice: 600 },
        ]},
        { key: "entertainment", items: [
          { name: "Gym Membership", averagePrice: 65, minPrice: 35, maxPrice: 110 },
          { name: "Entertainment (Monthly)", averagePrice: 150, minPrice: 80, maxPrice: 280 },
        ]},
      ],
    },
    // USA - Chicago (Numbeo 2024)
    "Chicago": {
      currency: "USD",
      source: "Numbeo Research (2024)",
      categories: [
        { key: "rent", items: [
          { name: "1BR City Center", averagePrice: 2100, minPrice: 1600, maxPrice: 2800 },
          { name: "1BR Outside Center", averagePrice: 1400, minPrice: 1000, maxPrice: 1900 },
        ]},
        { key: "food", items: [
          { name: "Groceries (Monthly)", averagePrice: 350, minPrice: 260, maxPrice: 460 },
          { name: "Dining Out (Monthly)", averagePrice: 280, minPrice: 150, maxPrice: 450 },
        ]},
        { key: "transportation", items: [
          { name: "CTA Pass", averagePrice: 105, minPrice: 100, maxPrice: 115 },
          { name: "Uber/Lyft (Monthly)", averagePrice: 120, minPrice: 70, maxPrice: 200 },
        ]},
        { key: "utilities", items: [
          { name: "Electric/Gas/Water", averagePrice: 140, minPrice: 100, maxPrice: 200 },
        ]},
        { key: "internet", items: [
          { name: "Internet (High-speed)", averagePrice: 60, minPrice: 40, maxPrice: 85 },
          { name: "Mobile Plan", averagePrice: 65, minPrice: 40, maxPrice: 95 },
        ]},
        { key: "healthcare", items: [
          { name: "Health Insurance (Monthly)", averagePrice: 380, minPrice: 250, maxPrice: 550 },
        ]},
        { key: "entertainment", items: [
          { name: "Gym Membership", averagePrice: 55, minPrice: 30, maxPrice: 100 },
          { name: "Entertainment (Monthly)", averagePrice: 140, minPrice: 80, maxPrice: 250 },
        ]},
      ],
    },
    // USA - Seattle (Numbeo 2024)
    "Seattle": {
      currency: "USD",
      source: "Numbeo Research (2024)",
      categories: [
        { key: "rent", items: [
          { name: "1BR City Center", averagePrice: 2300, minPrice: 1800, maxPrice: 3000 },
          { name: "1BR Outside Center", averagePrice: 1700, minPrice: 1300, maxPrice: 2200 },
        ]},
        { key: "food", items: [
          { name: "Groceries (Monthly)", averagePrice: 380, minPrice: 280, maxPrice: 500 },
          { name: "Dining Out (Monthly)", averagePrice: 320, minPrice: 170, maxPrice: 500 },
        ]},
        { key: "transportation", items: [
          { name: "Transit Pass", averagePrice: 99, minPrice: 90, maxPrice: 115 },
          { name: "Uber/Gas (Monthly)", averagePrice: 150, minPrice: 90, maxPrice: 250 },
        ]},
        { key: "utilities", items: [
          { name: "Electric/Gas/Water", averagePrice: 130, minPrice: 90, maxPrice: 180 },
        ]},
        { key: "internet", items: [
          { name: "Internet (High-speed)", averagePrice: 65, minPrice: 45, maxPrice: 90 },
          { name: "Mobile Plan", averagePrice: 70, minPrice: 45, maxPrice: 100 },
        ]},
        { key: "healthcare", items: [
          { name: "Health Insurance (Monthly)", averagePrice: 420, minPrice: 280, maxPrice: 600 },
        ]},
        { key: "entertainment", items: [
          { name: "Gym Membership", averagePrice: 60, minPrice: 35, maxPrice: 110 },
          { name: "Entertainment (Monthly)", averagePrice: 150, minPrice: 80, maxPrice: 280 },
        ]},
      ],
    },
    // USA - Austin (Numbeo 2024)
    "Austin": {
      currency: "USD",
      source: "Numbeo Research (2024)",
      categories: [
        { key: "rent", items: [
          { name: "1BR City Center", averagePrice: 1900, minPrice: 1400, maxPrice: 2500 },
          { name: "1BR Outside Center", averagePrice: 1400, minPrice: 1000, maxPrice: 1900 },
        ]},
        { key: "food", items: [
          { name: "Groceries (Monthly)", averagePrice: 350, minPrice: 260, maxPrice: 460 },
          { name: "Dining Out (Monthly)", averagePrice: 280, minPrice: 150, maxPrice: 450 },
        ]},
        { key: "transportation", items: [
          { name: "Transit Pass", averagePrice: 41, minPrice: 35, maxPrice: 50 },
          { name: "Gas/Uber (Monthly)", averagePrice: 180, minPrice: 100, maxPrice: 300 },
        ]},
        { key: "utilities", items: [
          { name: "Electric/Gas/Water", averagePrice: 150, minPrice: 100, maxPrice: 220 },
        ]},
        { key: "internet", items: [
          { name: "Internet (High-speed)", averagePrice: 60, minPrice: 40, maxPrice: 85 },
          { name: "Mobile Plan", averagePrice: 65, minPrice: 40, maxPrice: 95 },
        ]},
        { key: "healthcare", items: [
          { name: "Health Insurance (Monthly)", averagePrice: 380, minPrice: 250, maxPrice: 550 },
        ]},
        { key: "entertainment", items: [
          { name: "Gym Membership", averagePrice: 50, minPrice: 30, maxPrice: 90 },
          { name: "Entertainment (Monthly)", averagePrice: 140, minPrice: 80, maxPrice: 250 },
        ]},
      ],
    },
    // USA - Denver (Numbeo 2024)
    "Denver": {
      currency: "USD",
      source: "Numbeo Research (2024)",
      categories: [
        { key: "rent", items: [
          { name: "1BR City Center", averagePrice: 1800, minPrice: 1400, maxPrice: 2400 },
          { name: "1BR Outside Center", averagePrice: 1400, minPrice: 1000, maxPrice: 1800 },
        ]},
        { key: "food", items: [
          { name: "Groceries (Monthly)", averagePrice: 350, minPrice: 260, maxPrice: 460 },
          { name: "Dining Out (Monthly)", averagePrice: 260, minPrice: 140, maxPrice: 420 },
        ]},
        { key: "transportation", items: [
          { name: "RTD Pass", averagePrice: 114, minPrice: 100, maxPrice: 130 },
          { name: "Gas/Uber (Monthly)", averagePrice: 150, minPrice: 90, maxPrice: 250 },
        ]},
        { key: "utilities", items: [
          { name: "Electric/Gas/Water", averagePrice: 130, minPrice: 90, maxPrice: 180 },
        ]},
        { key: "internet", items: [
          { name: "Internet (High-speed)", averagePrice: 60, minPrice: 40, maxPrice: 85 },
          { name: "Mobile Plan", averagePrice: 65, minPrice: 40, maxPrice: 95 },
        ]},
        { key: "healthcare", items: [
          { name: "Health Insurance (Monthly)", averagePrice: 400, minPrice: 260, maxPrice: 580 },
        ]},
        { key: "entertainment", items: [
          { name: "Gym Membership", averagePrice: 55, minPrice: 30, maxPrice: 100 },
          { name: "Entertainment (Monthly)", averagePrice: 140, minPrice: 80, maxPrice: 250 },
        ]},
      ],
    },
    // USA - Washington DC (Numbeo 2024)
    "Washington DC": {
      currency: "USD",
      source: "Numbeo Research (2024)",
      categories: [
        { key: "rent", items: [
          { name: "1BR City Center", averagePrice: 2500, minPrice: 1900, maxPrice: 3200 },
          { name: "1BR Outside Center", averagePrice: 1800, minPrice: 1400, maxPrice: 2300 },
        ]},
        { key: "food", items: [
          { name: "Groceries (Monthly)", averagePrice: 380, minPrice: 280, maxPrice: 500 },
          { name: "Dining Out (Monthly)", averagePrice: 320, minPrice: 170, maxPrice: 500 },
        ]},
        { key: "transportation", items: [
          { name: "Metro Pass", averagePrice: 150, minPrice: 120, maxPrice: 190 },
          { name: "Uber/Lyft (Monthly)", averagePrice: 140, minPrice: 80, maxPrice: 240 },
        ]},
        { key: "utilities", items: [
          { name: "Electric/Gas/Water", averagePrice: 150, minPrice: 100, maxPrice: 210 },
        ]},
        { key: "internet", items: [
          { name: "Internet (High-speed)", averagePrice: 65, minPrice: 45, maxPrice: 90 },
          { name: "Mobile Plan", averagePrice: 70, minPrice: 45, maxPrice: 100 },
        ]},
        { key: "healthcare", items: [
          { name: "Health Insurance (Monthly)", averagePrice: 420, minPrice: 280, maxPrice: 620 },
        ]},
        { key: "entertainment", items: [
          { name: "Gym Membership", averagePrice: 70, minPrice: 40, maxPrice: 120 },
          { name: "Entertainment (Monthly)", averagePrice: 160, minPrice: 90, maxPrice: 280 },
        ]},
      ],
    },
    // USA - Boston (Numbeo 2024)
    "Boston": {
      currency: "USD",
      source: "Numbeo Research (2024)",
      categories: [
        { key: "rent", items: [
          { name: "1BR City Center", averagePrice: 2800, minPrice: 2200, maxPrice: 3600 },
          { name: "1BR Outside Center", averagePrice: 2100, minPrice: 1600, maxPrice: 2700 },
        ]},
        { key: "food", items: [
          { name: "Groceries (Monthly)", averagePrice: 400, minPrice: 300, maxPrice: 520 },
          { name: "Dining Out (Monthly)", averagePrice: 340, minPrice: 180, maxPrice: 540 },
        ]},
        { key: "transportation", items: [
          { name: "MBTA Pass", averagePrice: 90, minPrice: 80, maxPrice: 105 },
          { name: "Uber/Lyft (Monthly)", averagePrice: 130, minPrice: 75, maxPrice: 220 },
        ]},
        { key: "utilities", items: [
          { name: "Electric/Gas/Water", averagePrice: 160, minPrice: 110, maxPrice: 230 },
        ]},
        { key: "internet", items: [
          { name: "Internet (High-speed)", averagePrice: 65, minPrice: 45, maxPrice: 90 },
          { name: "Mobile Plan", averagePrice: 70, minPrice: 45, maxPrice: 100 },
        ]},
        { key: "healthcare", items: [
          { name: "Health Insurance (Monthly)", averagePrice: 450, minPrice: 300, maxPrice: 650 },
        ]},
        { key: "entertainment", items: [
          { name: "Gym Membership", averagePrice: 75, minPrice: 45, maxPrice: 130 },
          { name: "Entertainment (Monthly)", averagePrice: 170, minPrice: 95, maxPrice: 300 },
        ]},
      ],
    },
    // UK - London (Numbeo 2024)
    "London": {
      currency: "USD",
      source: "Numbeo Research (2024)",
      categories: [
        { key: "rent", items: [
          { name: "1BR City Center", averagePrice: 2400, minPrice: 1900, maxPrice: 3200 },
          { name: "1BR Outside Center", averagePrice: 1700, minPrice: 1300, maxPrice: 2200 },
        ]},
        { key: "food", items: [
          { name: "Groceries (Monthly)", averagePrice: 350, minPrice: 250, maxPrice: 480 },
          { name: "Dining Out (Monthly)", averagePrice: 300, minPrice: 160, maxPrice: 480 },
        ]},
        { key: "transportation", items: [
          { name: "Zone 1-3 Pass", averagePrice: 200, minPrice: 170, maxPrice: 250 },
          { name: "Uber/Taxi (Monthly)", averagePrice: 120, minPrice: 60, maxPrice: 200 },
        ]},
        { key: "utilities", items: [
          { name: "Electric/Gas/Water", averagePrice: 200, minPrice: 140, maxPrice: 280 },
        ]},
        { key: "internet", items: [
          { name: "Internet (High-speed)", averagePrice: 40, minPrice: 28, maxPrice: 60 },
          { name: "Mobile Plan", averagePrice: 25, minPrice: 15, maxPrice: 45 },
        ]},
        { key: "healthcare", items: [
          { name: "Private Insurance (Monthly)", averagePrice: 150, minPrice: 80, maxPrice: 300 },
        ]},
        { key: "entertainment", items: [
          { name: "Gym Membership", averagePrice: 60, minPrice: 30, maxPrice: 120 },
          { name: "Entertainment (Monthly)", averagePrice: 150, minPrice: 80, maxPrice: 280 },
        ]},
      ],
    },
    // France - Paris (Numbeo 2024)
    "Paris": {
      currency: "USD",
      source: "Numbeo Research (2024)",
      categories: [
        { key: "rent", items: [
          { name: "1BR City Center", averagePrice: 1500, minPrice: 1100, maxPrice: 2000 },
          { name: "1BR Outside Center", averagePrice: 1000, minPrice: 750, maxPrice: 1400 },
        ]},
        { key: "food", items: [
          { name: "Groceries (Monthly)", averagePrice: 350, minPrice: 250, maxPrice: 480 },
          { name: "Dining Out (Monthly)", averagePrice: 280, minPrice: 150, maxPrice: 450 },
        ]},
        { key: "transportation", items: [
          { name: "Navigo Pass", averagePrice: 90, minPrice: 80, maxPrice: 100 },
          { name: "Uber/Taxi (Monthly)", averagePrice: 80, minPrice: 40, maxPrice: 150 },
        ]},
        { key: "utilities", items: [
          { name: "Electric/Gas/Water", averagePrice: 180, minPrice: 120, maxPrice: 260 },
        ]},
        { key: "internet", items: [
          { name: "Internet (High-speed)", averagePrice: 35, minPrice: 25, maxPrice: 50 },
          { name: "Mobile Plan", averagePrice: 25, minPrice: 15, maxPrice: 40 },
        ]},
        { key: "healthcare", items: [
          { name: "Mutuelle (Monthly)", averagePrice: 60, minPrice: 35, maxPrice: 120 },
        ]},
        { key: "entertainment", items: [
          { name: "Gym Membership", averagePrice: 45, minPrice: 25, maxPrice: 80 },
          { name: "Entertainment (Monthly)", averagePrice: 120, minPrice: 70, maxPrice: 200 },
        ]},
      ],
    },
    // France - Nice (Numbeo 2024)
    "Nice": {
      currency: "USD",
      source: "Numbeo Research (2024)",
      categories: [
        { key: "rent", items: [
          { name: "1BR City Center", averagePrice: 1100, minPrice: 850, maxPrice: 1500 },
          { name: "1BR Outside Center", averagePrice: 800, minPrice: 600, maxPrice: 1100 },
        ]},
        { key: "food", items: [
          { name: "Groceries (Monthly)", averagePrice: 320, minPrice: 230, maxPrice: 440 },
          { name: "Dining Out (Monthly)", averagePrice: 250, minPrice: 140, maxPrice: 400 },
        ]},
        { key: "transportation", items: [
          { name: "Transit Pass", averagePrice: 40, minPrice: 35, maxPrice: 50 },
          { name: "Taxi/Uber (Monthly)", averagePrice: 70, minPrice: 35, maxPrice: 130 },
        ]},
        { key: "utilities", items: [
          { name: "Electric/Gas/Water", averagePrice: 150, minPrice: 100, maxPrice: 220 },
        ]},
        { key: "internet", items: [
          { name: "Internet (High-speed)", averagePrice: 35, minPrice: 25, maxPrice: 50 },
          { name: "Mobile Plan", averagePrice: 25, minPrice: 15, maxPrice: 40 },
        ]},
        { key: "healthcare", items: [
          { name: "Mutuelle (Monthly)", averagePrice: 55, minPrice: 30, maxPrice: 100 },
        ]},
        { key: "entertainment", items: [
          { name: "Gym Membership", averagePrice: 40, minPrice: 25, maxPrice: 70 },
          { name: "Entertainment (Monthly)", averagePrice: 100, minPrice: 60, maxPrice: 180 },
        ]},
      ],
    },
    // Netherlands - Amsterdam (Numbeo 2024)
    "Amsterdam": {
      currency: "USD",
      source: "Numbeo Research (2024)",
      categories: [
        { key: "rent", items: [
          { name: "1BR City Center", averagePrice: 2000, minPrice: 1500, maxPrice: 2600 },
          { name: "1BR Outside Center", averagePrice: 1500, minPrice: 1100, maxPrice: 2000 },
        ]},
        { key: "food", items: [
          { name: "Groceries (Monthly)", averagePrice: 320, minPrice: 240, maxPrice: 430 },
          { name: "Dining Out (Monthly)", averagePrice: 280, minPrice: 150, maxPrice: 450 },
        ]},
        { key: "transportation", items: [
          { name: "GVB Pass", averagePrice: 100, minPrice: 85, maxPrice: 120 },
          { name: "Bike (Maintenance)", averagePrice: 30, minPrice: 15, maxPrice: 60 },
        ]},
        { key: "utilities", items: [
          { name: "Electric/Gas/Water", averagePrice: 200, minPrice: 140, maxPrice: 280 },
        ]},
        { key: "internet", items: [
          { name: "Internet (High-speed)", averagePrice: 50, minPrice: 35, maxPrice: 70 },
          { name: "Mobile Plan", averagePrice: 25, minPrice: 15, maxPrice: 40 },
        ]},
        { key: "healthcare", items: [
          { name: "Health Insurance (Monthly)", averagePrice: 130, minPrice: 100, maxPrice: 180 },
        ]},
        { key: "entertainment", items: [
          { name: "Gym Membership", averagePrice: 45, minPrice: 25, maxPrice: 80 },
          { name: "Entertainment (Monthly)", averagePrice: 120, minPrice: 70, maxPrice: 200 },
        ]},
      ],
    },
    // Spain - Barcelona (Numbeo 2024)
    "Barcelona": {
      currency: "USD",
      source: "Numbeo Research (2024)",
      categories: [
        { key: "rent", items: [
          { name: "1BR City Center", averagePrice: 1200, minPrice: 900, maxPrice: 1600 },
          { name: "1BR Outside Center", averagePrice: 850, minPrice: 650, maxPrice: 1150 },
        ]},
        { key: "food", items: [
          { name: "Groceries (Monthly)", averagePrice: 280, minPrice: 200, maxPrice: 380 },
          { name: "Dining Out (Monthly)", averagePrice: 220, minPrice: 120, maxPrice: 360 },
        ]},
        { key: "transportation", items: [
          { name: "T-Casual Pass", averagePrice: 50, minPrice: 40, maxPrice: 65 },
          { name: "Taxi/Uber (Monthly)", averagePrice: 60, minPrice: 30, maxPrice: 110 },
        ]},
        { key: "utilities", items: [
          { name: "Electric/Gas/Water", averagePrice: 130, minPrice: 90, maxPrice: 190 },
        ]},
        { key: "internet", items: [
          { name: "Internet (High-speed)", averagePrice: 40, minPrice: 28, maxPrice: 55 },
          { name: "Mobile Plan", averagePrice: 20, minPrice: 12, maxPrice: 35 },
        ]},
        { key: "healthcare", items: [
          { name: "Private Insurance (Monthly)", averagePrice: 80, minPrice: 45, maxPrice: 150 },
        ]},
        { key: "entertainment", items: [
          { name: "Gym Membership", averagePrice: 45, minPrice: 25, maxPrice: 80 },
          { name: "Entertainment (Monthly)", averagePrice: 100, minPrice: 60, maxPrice: 180 },
        ]},
      ],
    },
    // Spain - Madrid (Numbeo 2024)
    "Madrid": {
      currency: "USD",
      source: "Numbeo Research (2024)",
      categories: [
        { key: "rent", items: [
          { name: "1BR City Center", averagePrice: 1100, minPrice: 850, maxPrice: 1500 },
          { name: "1BR Outside Center", averagePrice: 800, minPrice: 600, maxPrice: 1100 },
        ]},
        { key: "food", items: [
          { name: "Groceries (Monthly)", averagePrice: 260, minPrice: 190, maxPrice: 360 },
          { name: "Dining Out (Monthly)", averagePrice: 200, minPrice: 110, maxPrice: 330 },
        ]},
        { key: "transportation", items: [
          { name: "Metro Pass", averagePrice: 55, minPrice: 45, maxPrice: 70 },
          { name: "Taxi/Uber (Monthly)", averagePrice: 55, minPrice: 28, maxPrice: 100 },
        ]},
        { key: "utilities", items: [
          { name: "Electric/Gas/Water", averagePrice: 120, minPrice: 85, maxPrice: 180 },
        ]},
        { key: "internet", items: [
          { name: "Internet (High-speed)", averagePrice: 38, minPrice: 26, maxPrice: 55 },
          { name: "Mobile Plan", averagePrice: 18, minPrice: 10, maxPrice: 32 },
        ]},
        { key: "healthcare", items: [
          { name: "Private Insurance (Monthly)", averagePrice: 75, minPrice: 40, maxPrice: 140 },
        ]},
        { key: "entertainment", items: [
          { name: "Gym Membership", averagePrice: 40, minPrice: 22, maxPrice: 70 },
          { name: "Entertainment (Monthly)", averagePrice: 90, minPrice: 55, maxPrice: 160 },
        ]},
      ],
    },
    // Italy - Rome (Numbeo 2024)
    "Rome": {
      currency: "USD",
      source: "Numbeo Research (2024)",
      categories: [
        { key: "rent", items: [
          { name: "1BR City Center", averagePrice: 1100, minPrice: 850, maxPrice: 1500 },
          { name: "1BR Outside Center", averagePrice: 750, minPrice: 550, maxPrice: 1000 },
        ]},
        { key: "food", items: [
          { name: "Groceries (Monthly)", averagePrice: 280, minPrice: 200, maxPrice: 380 },
          { name: "Dining Out (Monthly)", averagePrice: 220, minPrice: 120, maxPrice: 360 },
        ]},
        { key: "transportation", items: [
          { name: "ATAC Pass", averagePrice: 40, minPrice: 35, maxPrice: 50 },
          { name: "Taxi/Uber (Monthly)", averagePrice: 60, minPrice: 30, maxPrice: 110 },
        ]},
        { key: "utilities", items: [
          { name: "Electric/Gas/Water", averagePrice: 160, minPrice: 110, maxPrice: 230 },
        ]},
        { key: "internet", items: [
          { name: "Internet (High-speed)", averagePrice: 32, minPrice: 22, maxPrice: 48 },
          { name: "Mobile Plan", averagePrice: 15, minPrice: 8, maxPrice: 28 },
        ]},
        { key: "healthcare", items: [
          { name: "Private Insurance (Monthly)", averagePrice: 70, minPrice: 40, maxPrice: 130 },
        ]},
        { key: "entertainment", items: [
          { name: "Gym Membership", averagePrice: 45, minPrice: 25, maxPrice: 80 },
          { name: "Entertainment (Monthly)", averagePrice: 90, minPrice: 55, maxPrice: 160 },
        ]},
      ],
    },
    // Italy - Milan (Numbeo 2024)
    "Milan": {
      currency: "USD",
      source: "Numbeo Research (2024)",
      categories: [
        { key: "rent", items: [
          { name: "1BR City Center", averagePrice: 1400, minPrice: 1050, maxPrice: 1850 },
          { name: "1BR Outside Center", averagePrice: 950, minPrice: 700, maxPrice: 1250 },
        ]},
        { key: "food", items: [
          { name: "Groceries (Monthly)", averagePrice: 300, minPrice: 220, maxPrice: 410 },
          { name: "Dining Out (Monthly)", averagePrice: 250, minPrice: 135, maxPrice: 400 },
        ]},
        { key: "transportation", items: [
          { name: "ATM Pass", averagePrice: 45, minPrice: 39, maxPrice: 55 },
          { name: "Taxi/Uber (Monthly)", averagePrice: 70, minPrice: 35, maxPrice: 130 },
        ]},
        { key: "utilities", items: [
          { name: "Electric/Gas/Water", averagePrice: 170, minPrice: 120, maxPrice: 245 },
        ]},
        { key: "internet", items: [
          { name: "Internet (High-speed)", averagePrice: 33, minPrice: 23, maxPrice: 50 },
          { name: "Mobile Plan", averagePrice: 16, minPrice: 9, maxPrice: 30 },
        ]},
        { key: "healthcare", items: [
          { name: "Private Insurance (Monthly)", averagePrice: 75, minPrice: 42, maxPrice: 140 },
        ]},
        { key: "entertainment", items: [
          { name: "Gym Membership", averagePrice: 50, minPrice: 28, maxPrice: 90 },
          { name: "Entertainment (Monthly)", averagePrice: 100, minPrice: 60, maxPrice: 180 },
        ]},
      ],
    },
    // Austria - Vienna (Numbeo 2024)
    "Vienna": {
      currency: "USD",
      source: "Numbeo Research (2024)",
      categories: [
        { key: "rent", items: [
          { name: "1BR City Center", averagePrice: 1050, minPrice: 800, maxPrice: 1400 },
          { name: "1BR Outside Center", averagePrice: 780, minPrice: 580, maxPrice: 1050 },
        ]},
        { key: "food", items: [
          { name: "Groceries (Monthly)", averagePrice: 300, minPrice: 220, maxPrice: 410 },
          { name: "Dining Out (Monthly)", averagePrice: 240, minPrice: 130, maxPrice: 390 },
        ]},
        { key: "transportation", items: [
          { name: "Wiener Linien Pass", averagePrice: 55, minPrice: 48, maxPrice: 65 },
          { name: "Taxi/Uber (Monthly)", averagePrice: 60, minPrice: 30, maxPrice: 110 },
        ]},
        { key: "utilities", items: [
          { name: "Electric/Gas/Water", averagePrice: 180, minPrice: 125, maxPrice: 260 },
        ]},
        { key: "internet", items: [
          { name: "Internet (High-speed)", averagePrice: 35, minPrice: 24, maxPrice: 52 },
          { name: "Mobile Plan", averagePrice: 18, minPrice: 10, maxPrice: 32 },
        ]},
        { key: "healthcare", items: [
          { name: "Private Insurance (Monthly)", averagePrice: 85, minPrice: 48, maxPrice: 160 },
        ]},
        { key: "entertainment", items: [
          { name: "Gym Membership", averagePrice: 40, minPrice: 22, maxPrice: 72 },
          { name: "Entertainment (Monthly)", averagePrice: 100, minPrice: 60, maxPrice: 180 },
        ]},
      ],
    },
    // Czech Republic - Prague (Numbeo 2024)
    "Prague": {
      currency: "USD",
      source: "Numbeo Research (2024)",
      categories: [
        { key: "rent", items: [
          { name: "1BR City Center", averagePrice: 900, minPrice: 680, maxPrice: 1200 },
          { name: "1BR Outside Center", averagePrice: 650, minPrice: 480, maxPrice: 880 },
        ]},
        { key: "food", items: [
          { name: "Groceries (Monthly)", averagePrice: 240, minPrice: 175, maxPrice: 330 },
          { name: "Dining Out (Monthly)", averagePrice: 180, minPrice: 100, maxPrice: 295 },
        ]},
        { key: "transportation", items: [
          { name: "DPP Pass", averagePrice: 28, minPrice: 24, maxPrice: 35 },
          { name: "Taxi/Uber (Monthly)", averagePrice: 45, minPrice: 22, maxPrice: 85 },
        ]},
        { key: "utilities", items: [
          { name: "Electric/Gas/Water", averagePrice: 160, minPrice: 110, maxPrice: 230 },
        ]},
        { key: "internet", items: [
          { name: "Internet (High-speed)", averagePrice: 22, minPrice: 15, maxPrice: 35 },
          { name: "Mobile Plan", averagePrice: 14, minPrice: 8, maxPrice: 25 },
        ]},
        { key: "healthcare", items: [
          { name: "Private Insurance (Monthly)", averagePrice: 55, minPrice: 30, maxPrice: 105 },
        ]},
        { key: "entertainment", items: [
          { name: "Gym Membership", averagePrice: 35, minPrice: 18, maxPrice: 65 },
          { name: "Entertainment (Monthly)", averagePrice: 75, minPrice: 45, maxPrice: 135 },
        ]},
      ],
    },
    // Ireland - Dublin (Numbeo 2024)
    "Dublin": {
      currency: "USD",
      source: "Numbeo Research (2024)",
      categories: [
        { key: "rent", items: [
          { name: "1BR City Center", averagePrice: 2100, minPrice: 1600, maxPrice: 2750 },
          { name: "1BR Outside Center", averagePrice: 1650, minPrice: 1250, maxPrice: 2150 },
        ]},
        { key: "food", items: [
          { name: "Groceries (Monthly)", averagePrice: 340, minPrice: 250, maxPrice: 460 },
          { name: "Dining Out (Monthly)", averagePrice: 280, minPrice: 150, maxPrice: 450 },
        ]},
        { key: "transportation", items: [
          { name: "Leap Card (Monthly)", averagePrice: 130, minPrice: 110, maxPrice: 160 },
          { name: "Taxi/Uber (Monthly)", averagePrice: 100, minPrice: 50, maxPrice: 180 },
        ]},
        { key: "utilities", items: [
          { name: "Electric/Gas/Water", averagePrice: 180, minPrice: 125, maxPrice: 260 },
        ]},
        { key: "internet", items: [
          { name: "Internet (High-speed)", averagePrice: 55, minPrice: 38, maxPrice: 80 },
          { name: "Mobile Plan", averagePrice: 25, minPrice: 15, maxPrice: 42 },
        ]},
        { key: "healthcare", items: [
          { name: "Private Insurance (Monthly)", averagePrice: 110, minPrice: 60, maxPrice: 200 },
        ]},
        { key: "entertainment", items: [
          { name: "Gym Membership", averagePrice: 55, minPrice: 30, maxPrice: 100 },
          { name: "Entertainment (Monthly)", averagePrice: 130, minPrice: 75, maxPrice: 225 },
        ]},
      ],
    },
    // Germany - Munich (Numbeo 2024)
    "Munich": {
      currency: "USD",
      source: "Numbeo Research (2024)",
      categories: [
        { key: "rent", items: [
          { name: "1BR City Center", averagePrice: 1600, minPrice: 1200, maxPrice: 2100 },
          { name: "1BR Outside Center", averagePrice: 1150, minPrice: 850, maxPrice: 1550 },
        ]},
        { key: "food", items: [
          { name: "Groceries (Monthly)", averagePrice: 300, minPrice: 220, maxPrice: 410 },
          { name: "Dining Out (Monthly)", averagePrice: 260, minPrice: 140, maxPrice: 420 },
        ]},
        { key: "transportation", items: [
          { name: "MVV Pass", averagePrice: 65, minPrice: 55, maxPrice: 80 },
          { name: "Taxi/Uber (Monthly)", averagePrice: 70, minPrice: 35, maxPrice: 130 },
        ]},
        { key: "utilities", items: [
          { name: "Electric/Gas/Water", averagePrice: 200, minPrice: 140, maxPrice: 290 },
        ]},
        { key: "internet", items: [
          { name: "Internet (High-speed)", averagePrice: 42, minPrice: 28, maxPrice: 62 },
          { name: "Mobile Plan", averagePrice: 20, minPrice: 12, maxPrice: 35 },
        ]},
        { key: "healthcare", items: [
          { name: "Insurance (Monthly)", averagePrice: 120, minPrice: 70, maxPrice: 200 },
        ]},
        { key: "entertainment", items: [
          { name: "Gym Membership", averagePrice: 50, minPrice: 28, maxPrice: 90 },
          { name: "Entertainment (Monthly)", averagePrice: 120, minPrice: 70, maxPrice: 210 },
        ]},
      ],
    },
    // Switzerland - Zurich (Numbeo 2024)
    "Zurich": {
      currency: "USD",
      source: "Numbeo Research (2024)",
      categories: [
        { key: "rent", items: [
          { name: "1BR City Center", averagePrice: 2400, minPrice: 1800, maxPrice: 3200 },
          { name: "1BR Outside Center", averagePrice: 1800, minPrice: 1350, maxPrice: 2400 },
        ]},
        { key: "food", items: [
          { name: "Groceries (Monthly)", averagePrice: 550, minPrice: 400, maxPrice: 750 },
          { name: "Dining Out (Monthly)", averagePrice: 500, minPrice: 270, maxPrice: 800 },
        ]},
        { key: "transportation", items: [
          { name: "ZVV Pass", averagePrice: 90, minPrice: 75, maxPrice: 110 },
          { name: "Taxi/Uber (Monthly)", averagePrice: 120, minPrice: 60, maxPrice: 220 },
        ]},
        { key: "utilities", items: [
          { name: "Electric/Gas/Water", averagePrice: 180, minPrice: 125, maxPrice: 260 },
        ]},
        { key: "internet", items: [
          { name: "Internet (High-speed)", averagePrice: 55, minPrice: 38, maxPrice: 80 },
          { name: "Mobile Plan", averagePrice: 60, minPrice: 35, maxPrice: 95 },
        ]},
        { key: "healthcare", items: [
          { name: "Insurance (Monthly)", averagePrice: 400, minPrice: 280, maxPrice: 600 },
        ]},
        { key: "entertainment", items: [
          { name: "Gym Membership", averagePrice: 100, minPrice: 55, maxPrice: 180 },
          { name: "Entertainment (Monthly)", averagePrice: 200, minPrice: 115, maxPrice: 350 },
        ]},
      ],
    },
    // Nigeria - Lagos (Numbeo 2024)
    "Lagos": {
      currency: "USD",
      source: "Numbeo Research (2024)",
      categories: [
        { key: "rent", items: [
          { name: "1BR City Center", averagePrice: 650, minPrice: 400, maxPrice: 1000 },
          { name: "1BR Outside Center", averagePrice: 350, minPrice: 200, maxPrice: 550 },
        ]},
        { key: "food", items: [
          { name: "Groceries (Monthly)", averagePrice: 200, minPrice: 140, maxPrice: 290 },
          { name: "Dining Out (Monthly)", averagePrice: 120, minPrice: 60, maxPrice: 200 },
        ]},
        { key: "transportation", items: [
          { name: "Bus/Danfo (Monthly)", averagePrice: 50, minPrice: 30, maxPrice: 80 },
          { name: "Taxi/Uber (Monthly)", averagePrice: 100, minPrice: 50, maxPrice: 180 },
        ]},
        { key: "utilities", items: [
          { name: "Electric/Generator/Water", averagePrice: 100, minPrice: 60, maxPrice: 160 },
        ]},
        { key: "internet", items: [
          { name: "Internet (High-speed)", averagePrice: 45, minPrice: 28, maxPrice: 70 },
          { name: "Mobile Plan", averagePrice: 20, minPrice: 10, maxPrice: 35 },
        ]},
        { key: "healthcare", items: [
          { name: "Private Insurance (Monthly)", averagePrice: 80, minPrice: 40, maxPrice: 150 },
        ]},
        { key: "entertainment", items: [
          { name: "Gym Membership", averagePrice: 50, minPrice: 25, maxPrice: 90 },
          { name: "Entertainment (Monthly)", averagePrice: 80, minPrice: 40, maxPrice: 150 },
        ]},
      ],
    },
    // Egypt - Cairo (Numbeo 2024)
    "Cairo": {
      currency: "USD",
      source: "Numbeo Research (2024)",
      categories: [
        { key: "rent", items: [
          { name: "1BR City Center", averagePrice: 350, minPrice: 220, maxPrice: 550 },
          { name: "1BR Outside Center", averagePrice: 200, minPrice: 120, maxPrice: 320 },
        ]},
        { key: "food", items: [
          { name: "Groceries (Monthly)", averagePrice: 120, minPrice: 80, maxPrice: 180 },
          { name: "Dining Out (Monthly)", averagePrice: 80, minPrice: 40, maxPrice: 140 },
        ]},
        { key: "transportation", items: [
          { name: "Metro/Bus (Monthly)", averagePrice: 15, minPrice: 10, maxPrice: 25 },
          { name: "Taxi/Uber (Monthly)", averagePrice: 40, minPrice: 20, maxPrice: 75 },
        ]},
        { key: "utilities", items: [
          { name: "Electric/Gas/Water", averagePrice: 30, minPrice: 18, maxPrice: 50 },
        ]},
        { key: "internet", items: [
          { name: "Internet (High-speed)", averagePrice: 15, minPrice: 10, maxPrice: 25 },
          { name: "Mobile Plan", averagePrice: 10, minPrice: 5, maxPrice: 18 },
        ]},
        { key: "healthcare", items: [
          { name: "Private Insurance (Monthly)", averagePrice: 40, minPrice: 20, maxPrice: 80 },
        ]},
        { key: "entertainment", items: [
          { name: "Gym Membership", averagePrice: 25, minPrice: 12, maxPrice: 50 },
          { name: "Entertainment (Monthly)", averagePrice: 50, minPrice: 25, maxPrice: 90 },
        ]},
      ],
    },
    // South Africa - Johannesburg (Numbeo 2024)
    "Johannesburg": {
      currency: "USD",
      source: "Numbeo Research (2024)",
      categories: [
        { key: "rent", items: [
          { name: "1BR City Center", averagePrice: 500, minPrice: 350, maxPrice: 750 },
          { name: "1BR Outside Center", averagePrice: 350, minPrice: 220, maxPrice: 520 },
        ]},
        { key: "food", items: [
          { name: "Groceries (Monthly)", averagePrice: 180, minPrice: 130, maxPrice: 260 },
          { name: "Dining Out (Monthly)", averagePrice: 120, minPrice: 65, maxPrice: 200 },
        ]},
        { key: "transportation", items: [
          { name: "Gautrain/Bus (Monthly)", averagePrice: 80, minPrice: 50, maxPrice: 120 },
          { name: "Uber (Monthly)", averagePrice: 100, minPrice: 50, maxPrice: 180 },
        ]},
        { key: "utilities", items: [
          { name: "Electric/Water", averagePrice: 80, minPrice: 50, maxPrice: 130 },
        ]},
        { key: "internet", items: [
          { name: "Internet (High-speed)", averagePrice: 45, minPrice: 30, maxPrice: 70 },
          { name: "Mobile Plan", averagePrice: 25, minPrice: 15, maxPrice: 42 },
        ]},
        { key: "healthcare", items: [
          { name: "Medical Aid (Monthly)", averagePrice: 150, minPrice: 80, maxPrice: 280 },
        ]},
        { key: "entertainment", items: [
          { name: "Gym Membership", averagePrice: 40, minPrice: 22, maxPrice: 72 },
          { name: "Entertainment (Monthly)", averagePrice: 80, minPrice: 45, maxPrice: 145 },
        ]},
      ],
    },
    // UAE - Dubai (Numbeo 2024)
    "Dubai": {
      currency: "USD",
      source: "Numbeo Research (2024)",
      categories: [
        { key: "rent", items: [
          { name: "1BR City Center", averagePrice: 2000, minPrice: 1500, maxPrice: 2800 },
          { name: "1BR Outside Center", averagePrice: 1300, minPrice: 900, maxPrice: 1800 },
        ]},
        { key: "food", items: [
          { name: "Groceries (Monthly)", averagePrice: 400, minPrice: 290, maxPrice: 550 },
          { name: "Dining Out (Monthly)", averagePrice: 350, minPrice: 180, maxPrice: 580 },
        ]},
        { key: "transportation", items: [
          { name: "Metro Pass", averagePrice: 100, minPrice: 80, maxPrice: 130 },
          { name: "Taxi/Uber (Monthly)", averagePrice: 150, minPrice: 80, maxPrice: 280 },
        ]},
        { key: "utilities", items: [
          { name: "DEWA (Electric/Water/AC)", averagePrice: 180, minPrice: 120, maxPrice: 280 },
        ]},
        { key: "internet", items: [
          { name: "Internet (High-speed)", averagePrice: 100, minPrice: 70, maxPrice: 150 },
          { name: "Mobile Plan", averagePrice: 55, minPrice: 35, maxPrice: 90 },
        ]},
        { key: "healthcare", items: [
          { name: "Insurance (Monthly)", averagePrice: 200, minPrice: 120, maxPrice: 350 },
        ]},
        { key: "entertainment", items: [
          { name: "Gym Membership", averagePrice: 80, minPrice: 45, maxPrice: 150 },
          { name: "Entertainment (Monthly)", averagePrice: 200, minPrice: 110, maxPrice: 360 },
        ]},
      ],
    },
    // Israel - Tel Aviv (Numbeo 2024)
    "Tel Aviv": {
      currency: "USD",
      source: "Numbeo Research (2024)",
      categories: [
        { key: "rent", items: [
          { name: "1BR City Center", averagePrice: 1800, minPrice: 1400, maxPrice: 2400 },
          { name: "1BR Outside Center", averagePrice: 1300, minPrice: 950, maxPrice: 1750 },
        ]},
        { key: "food", items: [
          { name: "Groceries (Monthly)", averagePrice: 450, minPrice: 330, maxPrice: 620 },
          { name: "Dining Out (Monthly)", averagePrice: 350, minPrice: 190, maxPrice: 580 },
        ]},
        { key: "transportation", items: [
          { name: "Rav-Kav (Monthly)", averagePrice: 70, minPrice: 55, maxPrice: 90 },
          { name: "Taxi/Gett (Monthly)", averagePrice: 100, minPrice: 50, maxPrice: 180 },
        ]},
        { key: "utilities", items: [
          { name: "Electric/Gas/Water", averagePrice: 150, minPrice: 100, maxPrice: 220 },
        ]},
        { key: "internet", items: [
          { name: "Internet (High-speed)", averagePrice: 35, minPrice: 24, maxPrice: 52 },
          { name: "Mobile Plan", averagePrice: 30, minPrice: 18, maxPrice: 50 },
        ]},
        { key: "healthcare", items: [
          { name: "Supplemental Insurance (Monthly)", averagePrice: 60, minPrice: 35, maxPrice: 110 },
        ]},
        { key: "entertainment", items: [
          { name: "Gym Membership", averagePrice: 75, minPrice: 40, maxPrice: 135 },
          { name: "Entertainment (Monthly)", averagePrice: 150, minPrice: 85, maxPrice: 265 },
        ]},
      ],
    },
    // Hong Kong (Numbeo 2024)
    "Hong Kong": {
      currency: "USD",
      source: "Numbeo Research (2024)",
      categories: [
        { key: "rent", items: [
          { name: "1BR City Center", averagePrice: 2200, minPrice: 1700, maxPrice: 3000 },
          { name: "1BR Outside Center", averagePrice: 1500, minPrice: 1100, maxPrice: 2000 },
        ]},
        { key: "food", items: [
          { name: "Groceries (Monthly)", averagePrice: 400, minPrice: 290, maxPrice: 550 },
          { name: "Dining Out (Monthly)", averagePrice: 300, minPrice: 160, maxPrice: 500 },
        ]},
        { key: "transportation", items: [
          { name: "Octopus/MTR Pass", averagePrice: 65, minPrice: 50, maxPrice: 85 },
          { name: "Taxi (Monthly)", averagePrice: 80, minPrice: 40, maxPrice: 150 },
        ]},
        { key: "utilities", items: [
          { name: "Electric/Gas/Water", averagePrice: 150, minPrice: 100, maxPrice: 220 },
        ]},
        { key: "internet", items: [
          { name: "Internet (High-speed)", averagePrice: 25, minPrice: 18, maxPrice: 40 },
          { name: "Mobile Plan", averagePrice: 25, minPrice: 15, maxPrice: 42 },
        ]},
        { key: "healthcare", items: [
          { name: "Private Insurance (Monthly)", averagePrice: 200, minPrice: 120, maxPrice: 350 },
        ]},
        { key: "entertainment", items: [
          { name: "Gym Membership", averagePrice: 100, minPrice: 55, maxPrice: 180 },
          { name: "Entertainment (Monthly)", averagePrice: 150, minPrice: 85, maxPrice: 270 },
        ]},
      ],
    },
    // China - Shanghai (Numbeo 2024)
    "Shanghai": {
      currency: "USD",
      source: "Numbeo Research (2024)",
      categories: [
        { key: "rent", items: [
          { name: "1BR City Center", averagePrice: 1200, minPrice: 900, maxPrice: 1700 },
          { name: "1BR Outside Center", averagePrice: 700, minPrice: 500, maxPrice: 1000 },
        ]},
        { key: "food", items: [
          { name: "Groceries (Monthly)", averagePrice: 280, minPrice: 200, maxPrice: 400 },
          { name: "Dining Out (Monthly)", averagePrice: 200, minPrice: 100, maxPrice: 350 },
        ]},
        { key: "transportation", items: [
          { name: "Metro Pass", averagePrice: 40, minPrice: 30, maxPrice: 55 },
          { name: "Taxi/Didi (Monthly)", averagePrice: 80, minPrice: 40, maxPrice: 150 },
        ]},
        { key: "utilities", items: [
          { name: "Electric/Gas/Water", averagePrice: 60, minPrice: 40, maxPrice: 100 },
        ]},
        { key: "internet", items: [
          { name: "Internet (High-speed)", averagePrice: 20, minPrice: 12, maxPrice: 35 },
          { name: "Mobile Plan", averagePrice: 15, minPrice: 8, maxPrice: 28 },
        ]},
        { key: "healthcare", items: [
          { name: "Private Insurance (Monthly)", averagePrice: 150, minPrice: 80, maxPrice: 280 },
        ]},
        { key: "entertainment", items: [
          { name: "Gym Membership", averagePrice: 60, minPrice: 32, maxPrice: 110 },
          { name: "Entertainment (Monthly)", averagePrice: 100, minPrice: 55, maxPrice: 180 },
        ]},
      ],
    },
    // China - Beijing (Numbeo 2024)
    "Beijing": {
      currency: "USD",
      source: "Numbeo Research (2024)",
      categories: [
        { key: "rent", items: [
          { name: "1BR City Center", averagePrice: 1100, minPrice: 800, maxPrice: 1550 },
          { name: "1BR Outside Center", averagePrice: 650, minPrice: 450, maxPrice: 950 },
        ]},
        { key: "food", items: [
          { name: "Groceries (Monthly)", averagePrice: 260, minPrice: 185, maxPrice: 370 },
          { name: "Dining Out (Monthly)", averagePrice: 180, minPrice: 95, maxPrice: 320 },
        ]},
        { key: "transportation", items: [
          { name: "Metro Pass", averagePrice: 35, minPrice: 28, maxPrice: 50 },
          { name: "Taxi/Didi (Monthly)", averagePrice: 70, minPrice: 35, maxPrice: 135 },
        ]},
        { key: "utilities", items: [
          { name: "Electric/Gas/Water", averagePrice: 55, minPrice: 38, maxPrice: 95 },
        ]},
        { key: "internet", items: [
          { name: "Internet (High-speed)", averagePrice: 18, minPrice: 10, maxPrice: 32 },
          { name: "Mobile Plan", averagePrice: 14, minPrice: 7, maxPrice: 26 },
        ]},
        { key: "healthcare", items: [
          { name: "Private Insurance (Monthly)", averagePrice: 140, minPrice: 75, maxPrice: 260 },
        ]},
        { key: "entertainment", items: [
          { name: "Gym Membership", averagePrice: 55, minPrice: 28, maxPrice: 100 },
          { name: "Entertainment (Monthly)", averagePrice: 90, minPrice: 50, maxPrice: 165 },
        ]},
      ],
    },
    // India - Mumbai (Numbeo 2024)
    "Mumbai": {
      currency: "USD",
      source: "Numbeo Research (2024)",
      categories: [
        { key: "rent", items: [
          { name: "1BR City Center", averagePrice: 800, minPrice: 550, maxPrice: 1200 },
          { name: "1BR Outside Center", averagePrice: 400, minPrice: 250, maxPrice: 650 },
        ]},
        { key: "food", items: [
          { name: "Groceries (Monthly)", averagePrice: 150, minPrice: 100, maxPrice: 220 },
          { name: "Dining Out (Monthly)", averagePrice: 100, minPrice: 50, maxPrice: 180 },
        ]},
        { key: "transportation", items: [
          { name: "Local Train Pass", averagePrice: 15, minPrice: 10, maxPrice: 25 },
          { name: "Uber/Ola (Monthly)", averagePrice: 80, minPrice: 40, maxPrice: 150 },
        ]},
        { key: "utilities", items: [
          { name: "Electric/Gas/Water", averagePrice: 50, minPrice: 30, maxPrice: 85 },
        ]},
        { key: "internet", items: [
          { name: "Internet (High-speed)", averagePrice: 15, minPrice: 8, maxPrice: 28 },
          { name: "Mobile Plan", averagePrice: 5, minPrice: 2, maxPrice: 12 },
        ]},
        { key: "healthcare", items: [
          { name: "Private Insurance (Monthly)", averagePrice: 40, minPrice: 20, maxPrice: 80 },
        ]},
        { key: "entertainment", items: [
          { name: "Gym Membership", averagePrice: 30, minPrice: 15, maxPrice: 60 },
          { name: "Entertainment (Monthly)", averagePrice: 50, minPrice: 25, maxPrice: 95 },
        ]},
      ],
    },
    // India - Delhi (Numbeo 2024)
    "Delhi": {
      currency: "USD",
      source: "Numbeo Research (2024)",
      categories: [
        { key: "rent", items: [
          { name: "1BR City Center", averagePrice: 550, minPrice: 380, maxPrice: 850 },
          { name: "1BR Outside Center", averagePrice: 280, minPrice: 180, maxPrice: 450 },
        ]},
        { key: "food", items: [
          { name: "Groceries (Monthly)", averagePrice: 130, minPrice: 90, maxPrice: 195 },
          { name: "Dining Out (Monthly)", averagePrice: 85, minPrice: 42, maxPrice: 155 },
        ]},
        { key: "transportation", items: [
          { name: "Metro Pass", averagePrice: 20, minPrice: 14, maxPrice: 32 },
          { name: "Uber/Ola (Monthly)", averagePrice: 70, minPrice: 35, maxPrice: 130 },
        ]},
        { key: "utilities", items: [
          { name: "Electric/Gas/Water", averagePrice: 45, minPrice: 28, maxPrice: 75 },
        ]},
        { key: "internet", items: [
          { name: "Internet (High-speed)", averagePrice: 12, minPrice: 7, maxPrice: 22 },
          { name: "Mobile Plan", averagePrice: 5, minPrice: 2, maxPrice: 11 },
        ]},
        { key: "healthcare", items: [
          { name: "Private Insurance (Monthly)", averagePrice: 35, minPrice: 18, maxPrice: 70 },
        ]},
        { key: "entertainment", items: [
          { name: "Gym Membership", averagePrice: 25, minPrice: 12, maxPrice: 50 },
          { name: "Entertainment (Monthly)", averagePrice: 45, minPrice: 22, maxPrice: 85 },
        ]},
      ],
    },
    // India - Bangalore (Numbeo 2024)
    "Bangalore": {
      currency: "USD",
      source: "Numbeo Research (2024)",
      categories: [
        { key: "rent", items: [
          { name: "1BR City Center", averagePrice: 500, minPrice: 350, maxPrice: 780 },
          { name: "1BR Outside Center", averagePrice: 280, minPrice: 180, maxPrice: 440 },
        ]},
        { key: "food", items: [
          { name: "Groceries (Monthly)", averagePrice: 140, minPrice: 95, maxPrice: 205 },
          { name: "Dining Out (Monthly)", averagePrice: 90, minPrice: 45, maxPrice: 165 },
        ]},
        { key: "transportation", items: [
          { name: "Metro/Bus Pass", averagePrice: 22, minPrice: 15, maxPrice: 35 },
          { name: "Uber/Ola (Monthly)", averagePrice: 75, minPrice: 38, maxPrice: 140 },
        ]},
        { key: "utilities", items: [
          { name: "Electric/Gas/Water", averagePrice: 48, minPrice: 30, maxPrice: 80 },
        ]},
        { key: "internet", items: [
          { name: "Internet (High-speed)", averagePrice: 14, minPrice: 8, maxPrice: 25 },
          { name: "Mobile Plan", averagePrice: 5, minPrice: 2, maxPrice: 12 },
        ]},
        { key: "healthcare", items: [
          { name: "Private Insurance (Monthly)", averagePrice: 38, minPrice: 20, maxPrice: 75 },
        ]},
        { key: "entertainment", items: [
          { name: "Gym Membership", averagePrice: 28, minPrice: 14, maxPrice: 55 },
          { name: "Entertainment (Monthly)", averagePrice: 48, minPrice: 24, maxPrice: 90 },
        ]},
      ],
    },
    // Japan - Osaka (Numbeo 2024)
    "Osaka": {
      currency: "USD",
      source: "Numbeo Research (2024)",
      categories: [
        { key: "rent", items: [
          { name: "1BR City Center", averagePrice: 700, minPrice: 500, maxPrice: 1000 },
          { name: "1BR Outside Center", averagePrice: 480, minPrice: 350, maxPrice: 680 },
        ]},
        { key: "food", items: [
          { name: "Groceries (Monthly)", averagePrice: 280, minPrice: 200, maxPrice: 400 },
          { name: "Dining Out (Monthly)", averagePrice: 250, minPrice: 135, maxPrice: 420 },
        ]},
        { key: "transportation", items: [
          { name: "Metro/Bus Pass", averagePrice: 80, minPrice: 65, maxPrice: 100 },
          { name: "Taxi (Monthly)", averagePrice: 50, minPrice: 25, maxPrice: 95 },
        ]},
        { key: "utilities", items: [
          { name: "Electric/Gas/Water", averagePrice: 130, minPrice: 90, maxPrice: 190 },
        ]},
        { key: "internet", items: [
          { name: "Internet (High-speed)", averagePrice: 40, minPrice: 28, maxPrice: 60 },
          { name: "Mobile Plan", averagePrice: 45, minPrice: 25, maxPrice: 75 },
        ]},
        { key: "healthcare", items: [
          { name: "NHI Premium (Monthly)", averagePrice: 150, minPrice: 100, maxPrice: 230 },
        ]},
        { key: "entertainment", items: [
          { name: "Gym Membership", averagePrice: 55, minPrice: 30, maxPrice: 100 },
          { name: "Entertainment (Monthly)", averagePrice: 100, minPrice: 55, maxPrice: 180 },
        ]},
      ],
    },
    // Indonesia - Jakarta (Numbeo 2024)
    "Jakarta": {
      currency: "USD",
      source: "Numbeo Research (2024)",
      categories: [
        { key: "rent", items: [
          { name: "1BR City Center", averagePrice: 550, minPrice: 380, maxPrice: 850 },
          { name: "1BR Outside Center", averagePrice: 300, minPrice: 200, maxPrice: 480 },
        ]},
        { key: "food", items: [
          { name: "Groceries (Monthly)", averagePrice: 180, minPrice: 125, maxPrice: 265 },
          { name: "Dining Out (Monthly)", averagePrice: 130, minPrice: 65, maxPrice: 225 },
        ]},
        { key: "transportation", items: [
          { name: "TransJakarta/MRT Pass", averagePrice: 35, minPrice: 25, maxPrice: 50 },
          { name: "Gojek/Grab (Monthly)", averagePrice: 80, minPrice: 40, maxPrice: 150 },
        ]},
        { key: "utilities", items: [
          { name: "Electric/Water/AC", averagePrice: 65, minPrice: 40, maxPrice: 110 },
        ]},
        { key: "internet", items: [
          { name: "Internet (High-speed)", averagePrice: 28, minPrice: 18, maxPrice: 45 },
          { name: "Mobile Plan", averagePrice: 12, minPrice: 6, maxPrice: 22 },
        ]},
        { key: "healthcare", items: [
          { name: "Private Insurance (Monthly)", averagePrice: 80, minPrice: 42, maxPrice: 150 },
        ]},
        { key: "entertainment", items: [
          { name: "Gym Membership", averagePrice: 45, minPrice: 24, maxPrice: 85 },
          { name: "Entertainment (Monthly)", averagePrice: 70, minPrice: 38, maxPrice: 130 },
        ]},
      ],
    },
    // Brazil - Sao Paulo (Numbeo 2024)
    "Sao Paulo": {
      currency: "USD",
      source: "Numbeo Research (2024)",
      categories: [
        { key: "rent", items: [
          { name: "1BR City Center", averagePrice: 650, minPrice: 450, maxPrice: 950 },
          { name: "1BR Outside Center", averagePrice: 400, minPrice: 280, maxPrice: 600 },
        ]},
        { key: "food", items: [
          { name: "Groceries (Monthly)", averagePrice: 200, minPrice: 140, maxPrice: 295 },
          { name: "Dining Out (Monthly)", averagePrice: 150, minPrice: 78, maxPrice: 260 },
        ]},
        { key: "transportation", items: [
          { name: "Metro/Bus Pass", averagePrice: 45, minPrice: 38, maxPrice: 58 },
          { name: "Uber/99 (Monthly)", averagePrice: 90, minPrice: 45, maxPrice: 165 },
        ]},
        { key: "utilities", items: [
          { name: "Electric/Gas/Water", averagePrice: 80, minPrice: 52, maxPrice: 125 },
        ]},
        { key: "internet", items: [
          { name: "Internet (High-speed)", averagePrice: 25, minPrice: 15, maxPrice: 42 },
          { name: "Mobile Plan", averagePrice: 12, minPrice: 6, maxPrice: 22 },
        ]},
        { key: "healthcare", items: [
          { name: "Private Insurance (Monthly)", averagePrice: 120, minPrice: 65, maxPrice: 220 },
        ]},
        { key: "entertainment", items: [
          { name: "Gym Membership", averagePrice: 40, minPrice: 20, maxPrice: 75 },
          { name: "Entertainment (Monthly)", averagePrice: 80, minPrice: 42, maxPrice: 150 },
        ]},
      ],
    },
    // Colombia - Bogota (Numbeo 2024)
    "Bogota": {
      currency: "USD",
      source: "Numbeo Research (2024)",
      categories: [
        { key: "rent", items: [
          { name: "1BR City Center", averagePrice: 500, minPrice: 350, maxPrice: 750 },
          { name: "1BR Outside Center", averagePrice: 320, minPrice: 220, maxPrice: 480 },
        ]},
        { key: "food", items: [
          { name: "Groceries (Monthly)", averagePrice: 180, minPrice: 125, maxPrice: 265 },
          { name: "Dining Out (Monthly)", averagePrice: 120, minPrice: 62, maxPrice: 210 },
        ]},
        { key: "transportation", items: [
          { name: "TransMilenio Pass", averagePrice: 40, minPrice: 32, maxPrice: 52 },
          { name: "Taxi/Uber (Monthly)", averagePrice: 70, minPrice: 35, maxPrice: 130 },
        ]},
        { key: "utilities", items: [
          { name: "Electric/Gas/Water", averagePrice: 65, minPrice: 42, maxPrice: 100 },
        ]},
        { key: "internet", items: [
          { name: "Internet (High-speed)", averagePrice: 25, minPrice: 16, maxPrice: 40 },
          { name: "Mobile Plan", averagePrice: 15, minPrice: 8, maxPrice: 28 },
        ]},
        { key: "healthcare", items: [
          { name: "Private Insurance (Monthly)", averagePrice: 60, minPrice: 32, maxPrice: 115 },
        ]},
        { key: "entertainment", items: [
          { name: "Gym Membership", averagePrice: 35, minPrice: 18, maxPrice: 65 },
          { name: "Entertainment (Monthly)", averagePrice: 65, minPrice: 35, maxPrice: 120 },
        ]},
      ],
    },
    // Peru - Lima (Numbeo 2024)
    "Lima": {
      currency: "USD",
      source: "Numbeo Research (2024)",
      categories: [
        { key: "rent", items: [
          { name: "1BR City Center", averagePrice: 550, minPrice: 380, maxPrice: 820 },
          { name: "1BR Outside Center", averagePrice: 350, minPrice: 240, maxPrice: 520 },
        ]},
        { key: "food", items: [
          { name: "Groceries (Monthly)", averagePrice: 200, minPrice: 140, maxPrice: 295 },
          { name: "Dining Out (Monthly)", averagePrice: 140, minPrice: 72, maxPrice: 245 },
        ]},
        { key: "transportation", items: [
          { name: "Metropolitano Pass", averagePrice: 35, minPrice: 28, maxPrice: 48 },
          { name: "Taxi/Uber (Monthly)", averagePrice: 80, minPrice: 40, maxPrice: 150 },
        ]},
        { key: "utilities", items: [
          { name: "Electric/Gas/Water", averagePrice: 55, minPrice: 35, maxPrice: 90 },
        ]},
        { key: "internet", items: [
          { name: "Internet (High-speed)", averagePrice: 30, minPrice: 20, maxPrice: 48 },
          { name: "Mobile Plan", averagePrice: 15, minPrice: 8, maxPrice: 28 },
        ]},
        { key: "healthcare", items: [
          { name: "Private Insurance (Monthly)", averagePrice: 70, minPrice: 38, maxPrice: 135 },
        ]},
        { key: "entertainment", items: [
          { name: "Gym Membership", averagePrice: 40, minPrice: 20, maxPrice: 75 },
          { name: "Entertainment (Monthly)", averagePrice: 70, minPrice: 38, maxPrice: 130 },
        ]},
      ],
    },
    // Australia - Sydney (Numbeo 2024)
    "Sydney": {
      currency: "USD",
      source: "Numbeo Research (2024)",
      categories: [
        { key: "rent", items: [
          { name: "1BR City Center", averagePrice: 2000, minPrice: 1500, maxPrice: 2700 },
          { name: "1BR Outside Center", averagePrice: 1400, minPrice: 1050, maxPrice: 1900 },
        ]},
        { key: "food", items: [
          { name: "Groceries (Monthly)", averagePrice: 400, minPrice: 290, maxPrice: 550 },
          { name: "Dining Out (Monthly)", averagePrice: 320, minPrice: 170, maxPrice: 530 },
        ]},
        { key: "transportation", items: [
          { name: "Opal Card (Monthly)", averagePrice: 140, minPrice: 115, maxPrice: 175 },
          { name: "Uber/Taxi (Monthly)", averagePrice: 120, minPrice: 60, maxPrice: 220 },
        ]},
        { key: "utilities", items: [
          { name: "Electric/Gas/Water", averagePrice: 160, minPrice: 110, maxPrice: 235 },
        ]},
        { key: "internet", items: [
          { name: "Internet (High-speed)", averagePrice: 55, minPrice: 38, maxPrice: 82 },
          { name: "Mobile Plan", averagePrice: 35, minPrice: 20, maxPrice: 58 },
        ]},
        { key: "healthcare", items: [
          { name: "Private Insurance (Monthly)", averagePrice: 130, minPrice: 70, maxPrice: 240 },
        ]},
        { key: "entertainment", items: [
          { name: "Gym Membership", averagePrice: 60, minPrice: 32, maxPrice: 110 },
          { name: "Entertainment (Monthly)", averagePrice: 150, minPrice: 82, maxPrice: 270 },
        ]},
      ],
    },
    // Australia - Melbourne (Numbeo 2024)
    "Melbourne": {
      currency: "USD",
      source: "Numbeo Research (2024)",
      categories: [
        { key: "rent", items: [
          { name: "1BR City Center", averagePrice: 1700, minPrice: 1280, maxPrice: 2300 },
          { name: "1BR Outside Center", averagePrice: 1200, minPrice: 900, maxPrice: 1650 },
        ]},
        { key: "food", items: [
          { name: "Groceries (Monthly)", averagePrice: 380, minPrice: 275, maxPrice: 525 },
          { name: "Dining Out (Monthly)", averagePrice: 300, minPrice: 160, maxPrice: 500 },
        ]},
        { key: "transportation", items: [
          { name: "Myki Pass (Monthly)", averagePrice: 130, minPrice: 105, maxPrice: 165 },
          { name: "Uber/Taxi (Monthly)", averagePrice: 110, minPrice: 55, maxPrice: 200 },
        ]},
        { key: "utilities", items: [
          { name: "Electric/Gas/Water", averagePrice: 150, minPrice: 105, maxPrice: 225 },
        ]},
        { key: "internet", items: [
          { name: "Internet (High-speed)", averagePrice: 52, minPrice: 35, maxPrice: 78 },
          { name: "Mobile Plan", averagePrice: 32, minPrice: 18, maxPrice: 55 },
        ]},
        { key: "healthcare", items: [
          { name: "Private Insurance (Monthly)", averagePrice: 125, minPrice: 68, maxPrice: 230 },
        ]},
        { key: "entertainment", items: [
          { name: "Gym Membership", averagePrice: 55, minPrice: 30, maxPrice: 102 },
          { name: "Entertainment (Monthly)", averagePrice: 140, minPrice: 78, maxPrice: 255 },
        ]},
      ],
    },
    // New Zealand - Auckland (Numbeo 2024)
    "Auckland": {
      currency: "USD",
      source: "Numbeo Research (2024)",
      categories: [
        { key: "rent", items: [
          { name: "1BR City Center", averagePrice: 1400, minPrice: 1050, maxPrice: 1900 },
          { name: "1BR Outside Center", averagePrice: 1050, minPrice: 780, maxPrice: 1450 },
        ]},
        { key: "food", items: [
          { name: "Groceries (Monthly)", averagePrice: 380, minPrice: 275, maxPrice: 525 },
          { name: "Dining Out (Monthly)", averagePrice: 280, minPrice: 150, maxPrice: 470 },
        ]},
        { key: "transportation", items: [
          { name: "AT HOP (Monthly)", averagePrice: 180, minPrice: 145, maxPrice: 225 },
          { name: "Uber/Taxi (Monthly)", averagePrice: 100, minPrice: 50, maxPrice: 185 },
        ]},
        { key: "utilities", items: [
          { name: "Electric/Gas/Water", averagePrice: 140, minPrice: 95, maxPrice: 205 },
        ]},
        { key: "internet", items: [
          { name: "Internet (High-speed)", averagePrice: 55, minPrice: 38, maxPrice: 82 },
          { name: "Mobile Plan", averagePrice: 40, minPrice: 22, maxPrice: 68 },
        ]},
        { key: "healthcare", items: [
          { name: "Private Insurance (Monthly)", averagePrice: 100, minPrice: 55, maxPrice: 185 },
        ]},
        { key: "entertainment", items: [
          { name: "Gym Membership", averagePrice: 50, minPrice: 27, maxPrice: 92 },
          { name: "Entertainment (Monthly)", averagePrice: 120, minPrice: 65, maxPrice: 220 },
        ]},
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
    source: "Default Estimates",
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

  // Normalize city names for lookup - handle common variations
  const nameNormalization: Record<string, string> = {
    "New York City": "New York",
    "NYC": "New York",
    "Ho Chi Minh": "Ho Chi Minh City",
    "HCMC": "Ho Chi Minh City",
    "Saigon": "Ho Chi Minh City",
    "Chiang Mai": "Chiang Mai",
    "Beijing": "Beijing",
    "SF": "San Francisco",
    "LA": "Los Angeles",
  };
  
  const normalizedName = nameNormalization[cityName] || cityName;
  return cityData[normalizedName] || defaultData;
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
