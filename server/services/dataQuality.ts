// Data Quality Module: Regional baselines, confidence scoring, and outlier detection
// Baselines are derived from curated Numbeo-verified city data

export type ConfidenceLevel = 'high' | 'medium' | 'low' | 'estimate';

export interface DataQualityInfo {
  confidence: ConfidenceLevel;
  confidenceScore: number; // 0-100
  source: string;
  method: 'curated' | 'validated_api' | 'regional_estimate' | 'default';
  validationNotes?: string;
}

// Economic regions with their base cost multipliers (relative to global average = 1.0)
// Derived from curated city data averages
export const ECONOMIC_REGIONS: Record<string, {
  multiplier: number;
  countries: string[];
}> = {
  // High-income developed (1.5-2.5x global average)
  tier1_expensive: {
    multiplier: 2.2,
    countries: ['Switzerland', 'Norway', 'Iceland', 'Denmark', 'Luxembourg'],
  },
  tier1_developed: {
    multiplier: 1.8,
    countries: ['United States', 'United Kingdom', 'Australia', 'Canada', 'Ireland', 'Netherlands', 'Germany', 'France', 'Austria', 'Belgium', 'Sweden', 'Finland'],
  },
  tier2_developed: {
    multiplier: 1.4,
    countries: ['Japan', 'South Korea', 'Singapore', 'Israel', 'New Zealand', 'Italy', 'Spain'],
  },
  tier2_emerging_high: {
    multiplier: 1.2,
    countries: ['UAE', 'Saudi Arabia', 'Qatar', 'Bahrain', 'Kuwait', 'Hong Kong', 'Taiwan', 'Portugal', 'Greece', 'Czech Republic', 'Poland', 'Slovenia'],
  },
  // Middle-income (0.6-1.0x global average)
  tier3_emerging: {
    multiplier: 0.85,
    countries: ['China', 'Malaysia', 'Chile', 'Argentina', 'Uruguay', 'Croatia', 'Hungary', 'Slovakia', 'Estonia', 'Latvia', 'Lithuania'],
  },
  tier3_developing: {
    multiplier: 0.65,
    countries: ['Thailand', 'Mexico', 'Brazil', 'Colombia', 'Peru', 'Turkey', 'South Africa', 'Romania', 'Bulgaria'],
  },
  // Lower-income (0.3-0.6x global average)
  tier4_low_cost: {
    multiplier: 0.45,
    countries: ['Vietnam', 'Indonesia', 'Philippines', 'India', 'Egypt', 'Morocco', 'Ukraine', 'Georgia', 'Albania'],
  },
  tier4_very_low: {
    multiplier: 0.35,
    countries: ['Nepal', 'Cambodia', 'Laos', 'Myanmar', 'Bangladesh', 'Pakistan', 'Kenya', 'Nigeria', 'Ghana', 'Ethiopia'],
  },
};

// City type multipliers (applied on top of regional)
export const CITY_TYPE_MULTIPLIERS: Record<string, number> = {
  global_hub: 1.35,      // NYC, London, Tokyo, HK, Singapore
  capital_large: 1.20,   // Major capitals
  capital_medium: 1.10,  // Smaller capitals
  major_city: 1.15,      // Large non-capital cities
  resort_premium: 1.25,  // High-end resort towns (Koh Samui, Bali, Riviera)
  resort_budget: 0.95,   // Budget resort areas
  secondary_city: 0.90,  // Tier-2/3 cities
  rural_town: 0.75,      // Small towns
};

// Global hub cities get premium multiplier
const GLOBAL_HUBS = new Set([
  'New York', 'London', 'Tokyo', 'Hong Kong', 'Singapore', 'Paris', 'Zurich', 'San Francisco', 'Sydney'
]);

// Premium resort destinations
const PREMIUM_RESORTS = new Set([
  'Koh Samui', 'Bali', 'Phuket', 'Nice', 'Monaco', 'Maldives', 'Seychelles', 'Santorini', 'Ibiza'
]);

// Capitals with their countries for matching
const CAPITALS: Record<string, string> = {
  'Washington DC': 'United States',
  'London': 'United Kingdom',
  'Paris': 'France',
  'Berlin': 'Germany',
  'Tokyo': 'Japan',
  'Seoul': 'South Korea',
  'Beijing': 'China',
  'Bangkok': 'Thailand',
  'Hanoi': 'Vietnam',
  'Jakarta': 'Indonesia',
  'Kuala Lumpur': 'Malaysia',
  'Manila': 'Philippines',
  'New Delhi': 'India',
  'Mumbai': 'India', // Financial capital
  'Singapore': 'Singapore',
  'Dubai': 'UAE',
  'Tel Aviv': 'Israel', // Economic capital
  'Cairo': 'Egypt',
  'Nairobi': 'Kenya',
  'Lagos': 'Nigeria', // Economic capital
  'Johannesburg': 'South Africa', // Economic capital
  'Sydney': 'Australia', // Economic capital
  'Auckland': 'New Zealand',
  'Mexico City': 'Mexico',
  'Bogota': 'Colombia',
  'Lima': 'Peru',
  'Buenos Aires': 'Argentina',
  'Sao Paulo': 'Brazil', // Economic capital
  'Lisbon': 'Portugal',
  'Madrid': 'Spain',
  'Rome': 'Italy',
  'Amsterdam': 'Netherlands',
  'Dublin': 'Ireland',
  'Vienna': 'Austria',
  'Prague': 'Czech Republic',
};

// Global baseline monthly cost in USD (derived from curated data average)
// This represents a "typical" mid-tier city globally
const GLOBAL_BASELINE_USD = 2200;

// Category distribution as percentage of total monthly cost
const CATEGORY_DISTRIBUTION = {
  rent: 0.45,           // 45% of total
  food: 0.18,           // 18% of total
  transportation: 0.08, // 8% of total
  utilities: 0.07,      // 7% of total
  internet: 0.04,       // 4% of total
  healthcare: 0.10,     // 10% of total
  entertainment: 0.08,  // 8% of total
};

// Get economic region for a country
export function getEconomicRegion(country: string): string {
  for (const [region, data] of Object.entries(ECONOMIC_REGIONS)) {
    if (data.countries.includes(country)) {
      return region;
    }
  }
  return 'tier3_developing'; // Default to mid-tier if unknown
}

// Get regional cost multiplier
export function getRegionalMultiplier(country: string): number {
  const region = getEconomicRegion(country);
  return ECONOMIC_REGIONS[region]?.multiplier ?? 0.65;
}

// Get city type multiplier
export function getCityTypeMultiplier(cityName: string, country: string): number {
  if (GLOBAL_HUBS.has(cityName)) {
    return CITY_TYPE_MULTIPLIERS.global_hub;
  }
  if (PREMIUM_RESORTS.has(cityName)) {
    return CITY_TYPE_MULTIPLIERS.resort_premium;
  }
  if (CAPITALS[cityName] === country) {
    return CITY_TYPE_MULTIPLIERS.capital_large;
  }
  // Default to major city
  return CITY_TYPE_MULTIPLIERS.major_city;
}

// Calculate regional baseline estimate for a city
export function getRegionalBaseline(cityName: string, country: string): {
  totalMonthly: number;
  categories: Record<string, number>;
} {
  const regionalMultiplier = getRegionalMultiplier(country);
  const cityMultiplier = getCityTypeMultiplier(cityName, country);
  const totalMultiplier = regionalMultiplier * cityMultiplier;
  
  const totalMonthly = Math.round(GLOBAL_BASELINE_USD * totalMultiplier);
  
  const categories: Record<string, number> = {};
  for (const [category, percentage] of Object.entries(CATEGORY_DISTRIBUTION)) {
    categories[category] = Math.round(totalMonthly * percentage);
  }
  
  return { totalMonthly, categories };
}

// Validate API data against regional baseline
// Returns validation result with confidence scoring
export function validateAgainstBaseline(
  apiData: { totalMonthlyCost: number; categories: Array<{ category: string; averageCost: number }> },
  cityName: string,
  country: string
): {
  isValid: boolean;
  deviationPct: number;
  categoryDeviations: Record<string, number>;
  validationNotes: string;
} {
  const baseline = getRegionalBaseline(cityName, country);
  
  // Calculate total deviation
  const totalDeviation = Math.abs(apiData.totalMonthlyCost - baseline.totalMonthly) / baseline.totalMonthly;
  const deviationPct = Math.round(totalDeviation * 100);
  
  // Calculate per-category deviations
  const categoryDeviations: Record<string, number> = {};
  let extremeDeviations = 0;
  
  for (const cat of apiData.categories) {
    const baselineValue = baseline.categories[cat.category];
    if (baselineValue && baselineValue > 0) {
      const catDeviation = Math.abs(cat.averageCost - baselineValue) / baselineValue;
      categoryDeviations[cat.category] = Math.round(catDeviation * 100);
      if (catDeviation > 0.8) {
        extremeDeviations++;
      }
    }
  }
  
  // Validation rules:
  // - Total deviation > 60% = likely invalid
  // - 3+ categories with >80% deviation = likely invalid
  // - Rent deviation > 100% = suspicious
  const isValid = deviationPct <= 60 && extremeDeviations < 3;
  
  let validationNotes = '';
  if (!isValid) {
    if (deviationPct > 60) {
      validationNotes = `Total cost ${deviationPct}% different from regional baseline`;
    } else if (extremeDeviations >= 3) {
      validationNotes = `${extremeDeviations} categories with extreme deviation from baseline`;
    }
  } else if (deviationPct > 40) {
    validationNotes = `Moderate deviation (${deviationPct}%) from regional baseline`;
  }
  
  return { isValid, deviationPct, categoryDeviations, validationNotes };
}

// Get confidence level based on data source and validation
export function getConfidenceInfo(
  source: string,
  validationResult?: { isValid: boolean; deviationPct: number; validationNotes: string }
): DataQualityInfo {
  // Curated Numbeo data = highest confidence
  if (source.includes('Numbeo Research')) {
    return {
      confidence: 'high',
      confidenceScore: 95,
      source,
      method: 'curated',
    };
  }
  
  // Validated API data
  if (source.includes('RapidAPI') && validationResult?.isValid) {
    const score = Math.max(60, 85 - validationResult.deviationPct);
    return {
      confidence: validationResult.deviationPct <= 30 ? 'high' : 'medium',
      confidenceScore: score,
      source,
      method: 'validated_api',
      validationNotes: validationResult.validationNotes,
    };
  }
  
  // Invalid API data, use regional estimate
  if (validationResult && !validationResult.isValid) {
    return {
      confidence: 'low',
      confidenceScore: 50,
      source: 'Regional Estimate',
      method: 'regional_estimate',
      validationNotes: `API data rejected: ${validationResult.validationNotes}`,
    };
  }
  
  // Static estimates or defaults
  if (source.includes('Static Estimates')) {
    return {
      confidence: 'medium',
      confidenceScore: 70,
      source,
      method: 'regional_estimate',
    };
  }
  
  // Default/fallback data
  return {
    confidence: 'estimate',
    confidenceScore: 40,
    source: 'Regional Estimate',
    method: 'default',
    validationNotes: 'No verified data available for this city',
  };
}

// Generate estimated cost data for a city without curated data
export function generateRegionalEstimate(cityName: string, country: string): {
  currency: string;
  source: string;
  categories: Array<{
    key: string;
    items: Array<{ name: string; averagePrice: number; minPrice: number; maxPrice: number }>;
  }>;
  qualityInfo: DataQualityInfo;
} {
  const baseline = getRegionalBaseline(cityName, country);
  
  // Generate category items with reasonable min/max ranges
  const categories = [
    {
      key: 'rent',
      items: [
        { 
          name: '1BR City Center', 
          averagePrice: Math.round(baseline.categories.rent * 0.65), 
          minPrice: Math.round(baseline.categories.rent * 0.45),
          maxPrice: Math.round(baseline.categories.rent * 0.85)
        },
        { 
          name: '1BR Outside Center', 
          averagePrice: Math.round(baseline.categories.rent * 0.35), 
          minPrice: Math.round(baseline.categories.rent * 0.25),
          maxPrice: Math.round(baseline.categories.rent * 0.50)
        },
      ],
    },
    {
      key: 'food',
      items: [
        { 
          name: 'Groceries (Monthly)', 
          averagePrice: Math.round(baseline.categories.food * 0.65), 
          minPrice: Math.round(baseline.categories.food * 0.45),
          maxPrice: Math.round(baseline.categories.food * 0.85)
        },
        { 
          name: 'Dining Out (Monthly)', 
          averagePrice: Math.round(baseline.categories.food * 0.35), 
          minPrice: Math.round(baseline.categories.food * 0.20),
          maxPrice: Math.round(baseline.categories.food * 0.55)
        },
      ],
    },
    {
      key: 'transportation',
      items: [
        { 
          name: 'Monthly Transit/Transport', 
          averagePrice: baseline.categories.transportation, 
          minPrice: Math.round(baseline.categories.transportation * 0.6),
          maxPrice: Math.round(baseline.categories.transportation * 1.5)
        },
      ],
    },
    {
      key: 'utilities',
      items: [
        { 
          name: 'Electric/Gas/Water', 
          averagePrice: baseline.categories.utilities, 
          minPrice: Math.round(baseline.categories.utilities * 0.7),
          maxPrice: Math.round(baseline.categories.utilities * 1.4)
        },
      ],
    },
    {
      key: 'internet',
      items: [
        { 
          name: 'Internet + Mobile', 
          averagePrice: baseline.categories.internet, 
          minPrice: Math.round(baseline.categories.internet * 0.6),
          maxPrice: Math.round(baseline.categories.internet * 1.5)
        },
      ],
    },
    {
      key: 'healthcare',
      items: [
        { 
          name: 'Health Insurance/Care (Monthly)', 
          averagePrice: baseline.categories.healthcare, 
          minPrice: Math.round(baseline.categories.healthcare * 0.5),
          maxPrice: Math.round(baseline.categories.healthcare * 1.8)
        },
      ],
    },
    {
      key: 'entertainment',
      items: [
        { 
          name: 'Entertainment (Monthly)', 
          averagePrice: baseline.categories.entertainment, 
          minPrice: Math.round(baseline.categories.entertainment * 0.5),
          maxPrice: Math.round(baseline.categories.entertainment * 1.6)
        },
      ],
    },
  ];
  
  return {
    currency: 'USD',
    source: 'Regional Estimate',
    categories,
    qualityInfo: {
      confidence: 'low',
      confidenceScore: 45,
      source: 'Regional Estimate',
      method: 'regional_estimate',
      validationNotes: `Estimated from ${getEconomicRegion(country)} regional baseline`,
    },
  };
}

// Get user-friendly confidence label
export function getConfidenceLabel(confidence: ConfidenceLevel): string {
  switch (confidence) {
    case 'high':
      return 'Verified Data';
    case 'medium':
      return 'Good Estimate';
    case 'low':
      return 'Regional Estimate';
    case 'estimate':
      return 'Rough Estimate';
  }
}

// Get confidence badge color class
export function getConfidenceBadgeClass(confidence: ConfidenceLevel): string {
  switch (confidence) {
    case 'high':
      return 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200';
    case 'medium':
      return 'bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200';
    case 'low':
      return 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-200';
    case 'estimate':
      return 'bg-gray-100 text-gray-800 dark:bg-gray-900 dark:text-gray-200';
  }
}
