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

export async function getCostOfLiving(
  cityName: string,
  country: string,
  targetCurrency: string = "USD"
): Promise<CostOfLivingData> {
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

// Aggregate multiple items into representative category items
function aggregateCategoryItems(
  items: Array<{ name: string; averagePrice: number; minPrice?: number; maxPrice?: number }>,
  categoryKey: string
): Array<{ name: string; averagePrice: number; minPrice?: number; maxPrice?: number }> {
  if (items.length === 0) {
    // Return default estimates if no data
    return getDefaultCategoryItems(categoryKey);
  }
  
  // Keep top 3-5 most relevant items per category
  const relevantItems = items
    .filter(item => item.averagePrice > 0)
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
    const items = categoryMap[cat.key] || [];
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
    source: data.source,
    lastUpdated: new Date(),
    isLiveData,
  };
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
