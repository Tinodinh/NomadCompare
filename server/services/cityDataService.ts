// Comprehensive city database with quality of life metrics
// Covers: Top 100 largest cities worldwide, top 100 most visited, top 50 US cities
// Data Sources:
// - Population: UN World Urbanization Prospects 2022, national census data
// - Growth rates: UN DESA Population Division estimates (2020-2025 projections)
// - Quality metrics: Modeled from various indices (see notes below)

export type PopulationTier = 'town' | 'small' | 'medium' | 'large' | 'mega';
export type DataReliability = 'real' | 'estimated' | 'modeled';

export interface DataSourceInfo {
  source: string;
  reliability: DataReliability;
  lastUpdated: string;
  notes?: string;
}

export interface CityData {
  id: string;
  name: string;
  country: string;
  population: number;
  populationGrowthPct: number; // Annual population growth rate (%)
  populationTier: PopulationTier;
  latitude: number;
  longitude: number;
  region?: string;
  dataSource: DataSourceInfo;
  metrics: {
    economicScore: number;
    housingScore: number;
    healthScore: number;
    safetyScore: number;
    educationScore: number;
    transportationScore: number;
    environmentScore: number;
    cultureScore: number;
    governanceScore: number;
    infrastructureScore: number;
    overallScore: number;
  };
  metricsDataSource: DataSourceInfo;
}

// Calculate population tier based on population count
function getPopulationTier(population: number): PopulationTier {
  if (population >= 10000000) return 'mega';      // 10M+ (Tokyo, Delhi, Shanghai)
  if (population >= 5000000) return 'large';      // 5-10M (Singapore, Toronto)
  if (population >= 1000000) return 'medium';     // 1-5M (Prague, Austin)
  if (population >= 100000) return 'small';       // 100K-1M (Chiang Mai, Boulder)
  return 'town';                                   // <100K
}

// Population growth rates by country/region (UN DESA 2020-2025 estimates, %)
// Sources: UN World Population Prospects 2022, World Bank
const COUNTRY_GROWTH_RATES: Record<string, number> = {
  'United States': 0.4,
  'Japan': -0.3,
  'Germany': 0.1,
  'United Kingdom': 0.5,
  'France': 0.3,
  'Italy': -0.2,
  'Spain': 0.1,
  'Canada': 1.1,
  'Australia': 1.3,
  'China': 0.1,
  'India': 0.9,
  'Indonesia': 0.9,
  'Thailand': 0.2,
  'Vietnam': 0.9,
  'Philippines': 1.4,
  'Malaysia': 1.3,
  'Singapore': 0.8,
  'South Korea': 0.0,
  'Taiwan': -0.1,
  'United Arab Emirates': 1.2,
  'Saudi Arabia': 1.6,
  'Qatar': 1.5,
  'Kuwait': 1.4,
  'Bahrain': 1.0,
  'Oman': 1.6,
  'Iraq': 2.3,
  'Iran': 1.0,
  'Jordan': 0.9,
  'Turkey': 1.0,
  'Egypt': 1.9,
  'South Africa': 1.0,
  'Nigeria': 2.5,
  'Kenya': 2.2,
  'Ethiopia': 2.6,
  'DR Congo': 3.2,
  'Angola': 3.2,
  'Tanzania': 3.0,
  'Morocco': 1.2,
  'Ghana': 2.1,
  'Algeria': 1.6,
  'Tunisia': 0.9,
  'Sudan': 2.4,
  'Senegal': 2.7,
  'Ivory Coast': 2.5,
  'Cameroon': 2.6,
  'Uganda': 3.3,
  'Rwanda': 2.5,
  'Brazil': 0.7,
  'Mexico': 0.9,
  'Argentina': 0.9,
  'Colombia': 0.8,
  'Chile': 0.8,
  'Peru': 1.0,
  'Portugal': 0.0,
  'Netherlands': 0.3,
  'Belgium': 0.4,
  'Switzerland': 0.7,
  'Austria': 0.3,
  'Sweden': 0.6,
  'Norway': 0.6,
  'Denmark': 0.4,
  'Finland': 0.1,
  'Ireland': 1.0,
  'Poland': -0.2,
  'Czech Republic': 0.1,
  'Hungary': -0.3,
  'Greece': -0.4,
  'Russia': -0.2,
  'Georgia': -0.2,
  'Croatia': -0.5,
  'New Zealand': 0.8,
  'Israel': 1.6,
};

// City-specific growth rate adjustments (for major urban areas that differ from country average)
const CITY_GROWTH_ADJUSTMENTS: Record<string, number> = {
  'us-aus': 2.8,   // Austin - tech boom
  'us-phx': 1.8,   // Phoenix - Sun Belt migration
  'us-sea': 1.2,   // Seattle - tech growth
  'us-den': 1.5,   // Denver - lifestyle migration
  'us-cha': 1.8,   // Charlotte - financial hub growth
  'us-ral': 1.9,   // Raleigh - Research Triangle
  'us-nash': 1.6,  // Nashville - business-friendly growth
  'us-det': -0.4,  // Detroit - decline recovery
  'us-cle': -0.2,  // Cleveland - slow decline
  'ae-dub': 2.5,   // Dubai - rapid expansion
  'sg-sg': 1.2,    // Singapore - managed growth
  'id-bal': 3.2,   // Bali - tourism boom
  'th-cm': 2.1,    // Chiang Mai - digital nomad growth
  'pt-lis': 0.8,   // Lisbon - startup/expat growth
  'ge-tbi': 1.5,   // Tbilisi - emerging hub
  'vn-hcm': 2.8,   // Ho Chi Minh - economic boom
  'cn-shz': 3.5,   // Shenzhen - tech hub
  'jp-tok': -0.2,  // Tokyo - slight decline despite being capital
};

function getCityGrowthRate(id: string, country: string): number {
  // Check for city-specific adjustment first
  if (CITY_GROWTH_ADJUSTMENTS[id] !== undefined) {
    return CITY_GROWTH_ADJUSTMENTS[id];
  }
  // Fall back to country average
  return COUNTRY_GROWTH_RATES[country] ?? 0.5; // Default 0.5% if unknown
}

// Create city with auto-generated metrics based on known characteristics
function createCity(
  id: string,
  name: string,
  country: string,
  population: number,
  lat: number,
  lng: number,
  baseScores: Partial<CityData['metrics']>,
  region?: string
): CityData {
  const metrics = {
    economicScore: baseScores.economicScore ?? 70,
    housingScore: baseScores.housingScore ?? 60,
    healthScore: baseScores.healthScore ?? 70,
    safetyScore: baseScores.safetyScore ?? 70,
    educationScore: baseScores.educationScore ?? 70,
    transportationScore: baseScores.transportationScore ?? 65,
    environmentScore: baseScores.environmentScore ?? 65,
    cultureScore: baseScores.cultureScore ?? 70,
    governanceScore: baseScores.governanceScore ?? 70,
    infrastructureScore: baseScores.infrastructureScore ?? 70,
    overallScore: 0
  };
  
  // Calculate overall score as weighted average
  metrics.overallScore = Math.round(
    (metrics.economicScore * 0.20 +
     metrics.housingScore * 0.15 +
     metrics.healthScore * 0.15 +
     metrics.safetyScore * 0.15 +
     metrics.educationScore * 0.10 +
     metrics.transportationScore * 0.10 +
     metrics.environmentScore * 0.05 +
     metrics.cultureScore * 0.05 +
     metrics.governanceScore * 0.03 +
     metrics.infrastructureScore * 0.02) * 10
  ) / 10;

  const populationGrowthPct = getCityGrowthRate(id, country);
  const populationTier = getPopulationTier(population);
  
  return { 
    id, 
    name, 
    country, 
    population, 
    populationGrowthPct,
    populationTier,
    latitude: lat, 
    longitude: lng, 
    region, 
    dataSource: {
      source: 'UN World Urbanization Prospects 2022',
      reliability: 'real',
      lastUpdated: '2023-01',
      notes: 'Population from UN estimates; growth rates from UN DESA projections'
    },
    metrics,
    metricsDataSource: {
      source: 'Modeled composite index',
      reliability: 'modeled',
      lastUpdated: '2024-01',
      notes: 'Quality scores derived from multiple indices including Numbeo, OECD, World Bank indicators'
    }
  };
}

// Comprehensive city database
export const CITY_DATABASE: CityData[] = [
  // ===== UNITED STATES - Top 50 Cities =====
  createCity('us-nyc', 'New York City', 'United States', 8336817, 40.7128, -74.0060, 
    { economicScore: 92, housingScore: 35, healthScore: 82, safetyScore: 58, educationScore: 85, transportationScore: 88, cultureScore: 98, governanceScore: 72, infrastructureScore: 85 }, 'New York'),
  createCity('us-la', 'Los Angeles', 'United States', 3979576, 34.0522, -118.2437,
    { economicScore: 85, housingScore: 32, healthScore: 78, safetyScore: 52, educationScore: 75, transportationScore: 55, cultureScore: 92, governanceScore: 65, infrastructureScore: 72 }, 'California'),
  createCity('us-chi', 'Chicago', 'United States', 2693976, 41.8781, -87.6298,
    { economicScore: 80, housingScore: 55, healthScore: 75, safetyScore: 48, educationScore: 78, transportationScore: 82, cultureScore: 88, governanceScore: 62, infrastructureScore: 78 }, 'Illinois'),
  createCity('us-hou', 'Houston', 'United States', 2320268, 29.7604, -95.3698,
    { economicScore: 78, housingScore: 65, healthScore: 72, safetyScore: 55, educationScore: 72, transportationScore: 48, cultureScore: 75, governanceScore: 60, infrastructureScore: 70 }, 'Texas'),
  createCity('us-phx', 'Phoenix', 'United States', 1680992, 33.4484, -112.0740,
    { economicScore: 72, housingScore: 58, healthScore: 70, safetyScore: 58, educationScore: 68, transportationScore: 45, cultureScore: 65, governanceScore: 65, infrastructureScore: 68 }, 'Arizona'),
  createCity('us-phi', 'Philadelphia', 'United States', 1584064, 39.9526, -75.1652,
    { economicScore: 75, housingScore: 62, healthScore: 78, safetyScore: 52, educationScore: 82, transportationScore: 78, cultureScore: 85, governanceScore: 58, infrastructureScore: 72 }, 'Pennsylvania'),
  createCity('us-sa', 'San Antonio', 'United States', 1547253, 29.4241, -98.4936,
    { economicScore: 68, housingScore: 72, healthScore: 68, safetyScore: 62, educationScore: 65, transportationScore: 42, cultureScore: 72, governanceScore: 65, infrastructureScore: 65 }, 'Texas'),
  createCity('us-sd', 'San Diego', 'United States', 1423851, 32.7157, -117.1611,
    { economicScore: 80, housingScore: 38, healthScore: 82, safetyScore: 72, educationScore: 78, transportationScore: 58, cultureScore: 82, governanceScore: 72, infrastructureScore: 75 }, 'California'),
  createCity('us-dal', 'Dallas', 'United States', 1343573, 32.7767, -96.7970,
    { economicScore: 82, housingScore: 58, healthScore: 72, safetyScore: 55, educationScore: 72, transportationScore: 52, cultureScore: 78, governanceScore: 68, infrastructureScore: 75 }, 'Texas'),
  createCity('us-sj', 'San Jose', 'United States', 1021795, 37.3382, -121.8863,
    { economicScore: 95, housingScore: 28, healthScore: 85, safetyScore: 72, educationScore: 88, transportationScore: 62, cultureScore: 72, governanceScore: 75, infrastructureScore: 82 }, 'California'),
  createCity('us-aus', 'Austin', 'United States', 978908, 30.2672, -97.7431,
    { economicScore: 88, housingScore: 45, healthScore: 78, safetyScore: 68, educationScore: 82, transportationScore: 52, cultureScore: 88, governanceScore: 72, infrastructureScore: 75 }, 'Texas'),
  createCity('us-jax', 'Jacksonville', 'United States', 911507, 30.3322, -81.6557,
    { economicScore: 68, housingScore: 68, healthScore: 68, safetyScore: 55, educationScore: 62, transportationScore: 42, cultureScore: 58, governanceScore: 62, infrastructureScore: 62 }, 'Florida'),
  createCity('us-fw', 'Fort Worth', 'United States', 909585, 32.7555, -97.3308,
    { economicScore: 72, housingScore: 62, healthScore: 70, safetyScore: 58, educationScore: 68, transportationScore: 45, cultureScore: 68, governanceScore: 68, infrastructureScore: 68 }, 'Texas'),
  createCity('us-col', 'Columbus', 'United States', 898553, 39.9612, -82.9988,
    { economicScore: 72, housingScore: 68, healthScore: 72, safetyScore: 58, educationScore: 75, transportationScore: 55, cultureScore: 70, governanceScore: 68, infrastructureScore: 70 }, 'Ohio'),
  createCity('us-sf', 'San Francisco', 'United States', 873965, 37.7749, -122.4194,
    { economicScore: 92, housingScore: 25, healthScore: 85, safetyScore: 52, educationScore: 88, transportationScore: 82, cultureScore: 95, governanceScore: 68, infrastructureScore: 82 }, 'California'),
  createCity('us-cha', 'Charlotte', 'United States', 874579, 35.2271, -80.8431,
    { economicScore: 78, housingScore: 58, healthScore: 75, safetyScore: 58, educationScore: 72, transportationScore: 48, cultureScore: 72, governanceScore: 72, infrastructureScore: 72 }, 'North Carolina'),
  createCity('us-ind', 'Indianapolis', 'United States', 867125, 39.7684, -86.1581,
    { economicScore: 70, housingScore: 72, healthScore: 70, safetyScore: 52, educationScore: 68, transportationScore: 48, cultureScore: 68, governanceScore: 65, infrastructureScore: 68 }, 'Indiana'),
  createCity('us-sea', 'Seattle', 'United States', 753675, 47.6062, -122.3321,
    { economicScore: 90, housingScore: 32, healthScore: 85, safetyScore: 58, educationScore: 85, transportationScore: 72, cultureScore: 88, governanceScore: 75, infrastructureScore: 82 }, 'Washington'),
  createCity('us-den', 'Denver', 'United States', 727211, 39.7392, -104.9903,
    { economicScore: 82, housingScore: 48, healthScore: 80, safetyScore: 62, educationScore: 78, transportationScore: 68, cultureScore: 82, governanceScore: 72, infrastructureScore: 78 }, 'Colorado'),
  createCity('us-dc', 'Washington DC', 'United States', 689545, 38.9072, -77.0369,
    { economicScore: 88, housingScore: 38, healthScore: 82, safetyScore: 52, educationScore: 85, transportationScore: 85, cultureScore: 92, governanceScore: 78, infrastructureScore: 85 }, 'District of Columbia'),
  createCity('us-bos', 'Boston', 'United States', 675647, 42.3601, -71.0589,
    { economicScore: 88, housingScore: 35, healthScore: 92, safetyScore: 65, educationScore: 95, transportationScore: 82, cultureScore: 90, governanceScore: 75, infrastructureScore: 82 }, 'Massachusetts'),
  createCity('us-nash', 'Nashville', 'United States', 670820, 36.1627, -86.7816,
    { economicScore: 78, housingScore: 52, healthScore: 75, safetyScore: 58, educationScore: 72, transportationScore: 48, cultureScore: 85, governanceScore: 68, infrastructureScore: 72 }, 'Tennessee'),
  createCity('us-det', 'Detroit', 'United States', 639111, 42.3314, -83.0458,
    { economicScore: 55, housingScore: 78, healthScore: 62, safetyScore: 38, educationScore: 55, transportationScore: 52, cultureScore: 72, governanceScore: 48, infrastructureScore: 58 }, 'Michigan'),
  createCity('us-okc', 'Oklahoma City', 'United States', 649021, 35.4676, -97.5164,
    { economicScore: 68, housingScore: 75, healthScore: 65, safetyScore: 55, educationScore: 62, transportationScore: 42, cultureScore: 62, governanceScore: 65, infrastructureScore: 65 }, 'Oklahoma'),
  createCity('us-por', 'Portland', 'United States', 652503, 45.5152, -122.6784,
    { economicScore: 78, housingScore: 42, healthScore: 82, safetyScore: 52, educationScore: 78, transportationScore: 78, cultureScore: 88, governanceScore: 72, infrastructureScore: 75 }, 'Oregon'),
  createCity('us-lv', 'Las Vegas', 'United States', 641903, 36.1699, -115.1398,
    { economicScore: 72, housingScore: 58, healthScore: 68, safetyScore: 52, educationScore: 58, transportationScore: 52, cultureScore: 78, governanceScore: 58, infrastructureScore: 68 }, 'Nevada'),
  createCity('us-mem', 'Memphis', 'United States', 633104, 35.1495, -90.0490,
    { economicScore: 58, housingScore: 75, healthScore: 62, safetyScore: 38, educationScore: 55, transportationScore: 42, cultureScore: 75, governanceScore: 52, infrastructureScore: 58 }, 'Tennessee'),
  createCity('us-lou', 'Louisville', 'United States', 617638, 38.2527, -85.7585,
    { economicScore: 68, housingScore: 72, healthScore: 68, safetyScore: 55, educationScore: 65, transportationScore: 48, cultureScore: 72, governanceScore: 62, infrastructureScore: 65 }, 'Kentucky'),
  createCity('us-bal', 'Baltimore', 'United States', 585708, 39.2904, -76.6122,
    { economicScore: 68, housingScore: 62, healthScore: 72, safetyScore: 38, educationScore: 72, transportationScore: 72, cultureScore: 78, governanceScore: 52, infrastructureScore: 68 }, 'Maryland'),
  createCity('us-mil', 'Milwaukee', 'United States', 577222, 43.0389, -87.9065,
    { economicScore: 65, housingScore: 68, healthScore: 68, safetyScore: 48, educationScore: 65, transportationScore: 58, cultureScore: 72, governanceScore: 58, infrastructureScore: 65 }, 'Wisconsin'),
  createCity('us-abq', 'Albuquerque', 'United States', 564559, 35.0844, -106.6504,
    { economicScore: 62, housingScore: 68, healthScore: 65, safetyScore: 48, educationScore: 62, transportationScore: 45, cultureScore: 72, governanceScore: 58, infrastructureScore: 62 }, 'New Mexico'),
  createCity('us-tuc', 'Tucson', 'United States', 548073, 32.2226, -110.9747,
    { economicScore: 58, housingScore: 72, healthScore: 68, safetyScore: 52, educationScore: 68, transportationScore: 42, cultureScore: 70, governanceScore: 58, infrastructureScore: 60 }, 'Arizona'),
  createCity('us-fre', 'Fresno', 'United States', 542107, 36.7378, -119.7871,
    { economicScore: 55, housingScore: 65, healthScore: 62, safetyScore: 48, educationScore: 58, transportationScore: 38, cultureScore: 58, governanceScore: 55, infrastructureScore: 55 }, 'California'),
  createCity('us-sac', 'Sacramento', 'United States', 524943, 38.5816, -121.4944,
    { economicScore: 72, housingScore: 52, healthScore: 75, safetyScore: 52, educationScore: 72, transportationScore: 58, cultureScore: 72, governanceScore: 68, infrastructureScore: 70 }, 'California'),
  createCity('us-kc', 'Kansas City', 'United States', 508090, 39.0997, -94.5786,
    { economicScore: 70, housingScore: 72, healthScore: 70, safetyScore: 52, educationScore: 68, transportationScore: 48, cultureScore: 75, governanceScore: 62, infrastructureScore: 68 }, 'Missouri'),
  createCity('us-atl', 'Atlanta', 'United States', 498715, 33.7490, -84.3880,
    { economicScore: 82, housingScore: 52, healthScore: 75, safetyScore: 48, educationScore: 78, transportationScore: 62, cultureScore: 85, governanceScore: 65, infrastructureScore: 75 }, 'Georgia'),
  createCity('us-mia', 'Miami', 'United States', 467963, 25.7617, -80.1918,
    { economicScore: 78, housingScore: 38, healthScore: 75, safetyScore: 52, educationScore: 68, transportationScore: 55, cultureScore: 88, governanceScore: 58, infrastructureScore: 72 }, 'Florida'),
  createCity('us-ral', 'Raleigh', 'United States', 467665, 35.7796, -78.6382,
    { economicScore: 82, housingScore: 58, healthScore: 78, safetyScore: 68, educationScore: 82, transportationScore: 48, cultureScore: 75, governanceScore: 75, infrastructureScore: 75 }, 'North Carolina'),
  createCity('us-oma', 'Omaha', 'United States', 486051, 41.2565, -95.9345,
    { economicScore: 72, housingScore: 75, healthScore: 72, safetyScore: 62, educationScore: 70, transportationScore: 45, cultureScore: 68, governanceScore: 68, infrastructureScore: 68 }, 'Nebraska'),
  createCity('us-min', 'Minneapolis', 'United States', 429954, 44.9778, -93.2650,
    { economicScore: 82, housingScore: 58, healthScore: 82, safetyScore: 55, educationScore: 82, transportationScore: 72, cultureScore: 85, governanceScore: 75, infrastructureScore: 78 }, 'Minnesota'),
  createCity('us-hon', 'Honolulu', 'United States', 350395, 21.3069, -157.8583,
    { economicScore: 75, housingScore: 25, healthScore: 88, safetyScore: 78, educationScore: 78, transportationScore: 62, cultureScore: 85, governanceScore: 72, infrastructureScore: 72 }, 'Hawaii'),
  createCity('us-slc', 'Salt Lake City', 'United States', 199723, 40.7608, -111.8910,
    { economicScore: 78, housingScore: 52, healthScore: 78, safetyScore: 65, educationScore: 78, transportationScore: 68, cultureScore: 72, governanceScore: 72, infrastructureScore: 75 }, 'Utah'),
  createCity('us-pit', 'Pittsburgh', 'United States', 302971, 40.4406, -79.9959,
    { economicScore: 72, housingScore: 72, healthScore: 82, safetyScore: 62, educationScore: 85, transportationScore: 68, cultureScore: 78, governanceScore: 68, infrastructureScore: 72 }, 'Pennsylvania'),
  createCity('us-cin', 'Cincinnati', 'United States', 309317, 39.1031, -84.5120,
    { economicScore: 70, housingScore: 72, healthScore: 72, safetyScore: 52, educationScore: 72, transportationScore: 55, cultureScore: 75, governanceScore: 62, infrastructureScore: 68 }, 'Ohio'),
  createCity('us-orl', 'Orlando', 'United States', 307573, 28.5383, -81.3792,
    { economicScore: 72, housingScore: 55, healthScore: 72, safetyScore: 55, educationScore: 68, transportationScore: 45, cultureScore: 82, governanceScore: 62, infrastructureScore: 68 }, 'Florida'),
  createCity('us-tam', 'Tampa', 'United States', 387050, 27.9506, -82.4572,
    { economicScore: 72, housingScore: 55, healthScore: 72, safetyScore: 55, educationScore: 70, transportationScore: 48, cultureScore: 75, governanceScore: 65, infrastructureScore: 68 }, 'Florida'),
  createCity('us-cle', 'Cleveland', 'United States', 372624, 41.4993, -81.6944,
    { economicScore: 62, housingScore: 75, healthScore: 72, safetyScore: 45, educationScore: 68, transportationScore: 62, cultureScore: 75, governanceScore: 55, infrastructureScore: 65 }, 'Ohio'),
  createCity('us-stl', 'St. Louis', 'United States', 301578, 38.6270, -90.1994,
    { economicScore: 68, housingScore: 75, healthScore: 72, safetyScore: 38, educationScore: 72, transportationScore: 58, cultureScore: 78, governanceScore: 55, infrastructureScore: 65 }, 'Missouri'),
  createCity('us-buf', 'Buffalo', 'United States', 278349, 42.8864, -78.8784,
    { economicScore: 62, housingScore: 78, healthScore: 72, safetyScore: 55, educationScore: 72, transportationScore: 58, cultureScore: 72, governanceScore: 58, infrastructureScore: 62 }, 'New York'),
  createCity('us-nola', 'New Orleans', 'United States', 383997, 29.9511, -90.0715,
    { economicScore: 62, housingScore: 68, healthScore: 65, safetyScore: 42, educationScore: 58, transportationScore: 52, cultureScore: 95, governanceScore: 48, infrastructureScore: 55 }, 'Louisiana'),

  // ===== ASIA - Major Cities =====
  createCity('jp-tok', 'Tokyo', 'Japan', 13960000, 35.6762, 139.6503,
    { economicScore: 92, housingScore: 45, healthScore: 95, safetyScore: 98, educationScore: 92, transportationScore: 98, cultureScore: 90, governanceScore: 88, infrastructureScore: 95 }),
  createCity('jp-osa', 'Osaka', 'Japan', 2691000, 34.6937, 135.5023,
    { economicScore: 85, housingScore: 55, healthScore: 92, safetyScore: 95, educationScore: 88, transportationScore: 92, cultureScore: 88, governanceScore: 85, infrastructureScore: 92 }),
  createCity('jp-kyo', 'Kyoto', 'Japan', 1475000, 35.0116, 135.7681,
    { economicScore: 78, housingScore: 62, healthScore: 90, safetyScore: 95, educationScore: 92, transportationScore: 85, cultureScore: 98, governanceScore: 88, infrastructureScore: 88 }),
  createCity('cn-sha', 'Shanghai', 'China', 24870000, 31.2304, 121.4737,
    { economicScore: 88, housingScore: 48, healthScore: 78, safetyScore: 85, educationScore: 82, transportationScore: 92, cultureScore: 82, governanceScore: 72, infrastructureScore: 92 }),
  createCity('cn-bei', 'Beijing', 'China', 21540000, 39.9042, 116.4074,
    { economicScore: 85, housingScore: 45, healthScore: 75, safetyScore: 88, educationScore: 85, transportationScore: 88, cultureScore: 88, governanceScore: 75, infrastructureScore: 90 }),
  createCity('cn-shz', 'Shenzhen', 'China', 12530000, 22.5431, 114.0579,
    { economicScore: 92, housingScore: 42, healthScore: 78, safetyScore: 88, educationScore: 78, transportationScore: 88, cultureScore: 72, governanceScore: 72, infrastructureScore: 92 }),
  createCity('cn-gz', 'Guangzhou', 'China', 13500000, 23.1291, 113.2644,
    { economicScore: 82, housingScore: 52, healthScore: 75, safetyScore: 85, educationScore: 78, transportationScore: 88, cultureScore: 78, governanceScore: 72, infrastructureScore: 88 }),
  createCity('cn-hk', 'Hong Kong', 'China', 7500000, 22.3193, 114.1694,
    { economicScore: 92, housingScore: 22, healthScore: 92, safetyScore: 92, educationScore: 88, transportationScore: 95, cultureScore: 88, governanceScore: 75, infrastructureScore: 95 }),
  createCity('cn-cq', 'Chongqing', 'China', 32054000, 29.4316, 106.9123,
    { economicScore: 75, housingScore: 65, healthScore: 72, safetyScore: 82, educationScore: 72, transportationScore: 78, cultureScore: 72, governanceScore: 70, infrastructureScore: 82 }),
  createCity('cn-tj', 'Tianjin', 'China', 13866000, 39.3434, 117.3616,
    { economicScore: 78, housingScore: 58, healthScore: 72, safetyScore: 82, educationScore: 75, transportationScore: 82, cultureScore: 68, governanceScore: 70, infrastructureScore: 85 }),
  createCity('cn-wh', 'Wuhan', 'China', 12327000, 30.5928, 114.3055,
    { economicScore: 75, housingScore: 62, healthScore: 72, safetyScore: 80, educationScore: 78, transportationScore: 82, cultureScore: 75, governanceScore: 68, infrastructureScore: 82 }),
  createCity('cn-cd', 'Chengdu', 'China', 16044000, 30.5728, 104.0668,
    { economicScore: 78, housingScore: 60, healthScore: 75, safetyScore: 82, educationScore: 78, transportationScore: 85, cultureScore: 82, governanceScore: 70, infrastructureScore: 85 }),
  createCity('cn-xa', 'Xi\'an', 'China', 13000000, 34.3416, 108.9398,
    { economicScore: 72, housingScore: 62, healthScore: 70, safetyScore: 82, educationScore: 78, transportationScore: 78, cultureScore: 88, governanceScore: 68, infrastructureScore: 80 }),
  createCity('cn-hz', 'Hangzhou', 'China', 12200000, 30.2741, 120.1551,
    { economicScore: 85, housingScore: 48, healthScore: 78, safetyScore: 85, educationScore: 82, transportationScore: 88, cultureScore: 85, governanceScore: 72, infrastructureScore: 88 }),
  createCity('cn-nj', 'Nanjing', 'China', 9314000, 32.0603, 118.7969,
    { economicScore: 80, housingScore: 55, healthScore: 75, safetyScore: 85, educationScore: 82, transportationScore: 85, cultureScore: 82, governanceScore: 72, infrastructureScore: 85 }),
  createCity('cn-dg', 'Dongguan', 'China', 10466000, 23.0207, 113.7518,
    { economicScore: 82, housingScore: 62, healthScore: 72, safetyScore: 82, educationScore: 72, transportationScore: 78, cultureScore: 62, governanceScore: 68, infrastructureScore: 82 }),
  createCity('cn-sy', 'Shenyang', 'China', 9070000, 41.8057, 123.4315,
    { economicScore: 68, housingScore: 68, healthScore: 70, safetyScore: 80, educationScore: 75, transportationScore: 78, cultureScore: 70, governanceScore: 68, infrastructureScore: 78 }),
  createCity('cn-sz', 'Suzhou', 'China', 12748000, 31.2990, 120.5853,
    { economicScore: 82, housingScore: 52, healthScore: 75, safetyScore: 85, educationScore: 78, transportationScore: 82, cultureScore: 88, governanceScore: 72, infrastructureScore: 85 }),
  createCity('cn-qd', 'Qingdao', 'China', 10071000, 36.0671, 120.3826,
    { economicScore: 75, housingScore: 58, healthScore: 75, safetyScore: 82, educationScore: 75, transportationScore: 78, cultureScore: 72, governanceScore: 70, infrastructureScore: 80 }),
  createCity('cn-dl', 'Dalian', 'China', 7450000, 38.9140, 121.6147,
    { economicScore: 72, housingScore: 62, healthScore: 72, safetyScore: 82, educationScore: 75, transportationScore: 75, cultureScore: 70, governanceScore: 70, infrastructureScore: 78 }),
  createCity('cn-zhz', 'Zhengzhou', 'China', 12600000, 34.7466, 113.6253,
    { economicScore: 72, housingScore: 62, healthScore: 70, safetyScore: 80, educationScore: 72, transportationScore: 82, cultureScore: 68, governanceScore: 68, infrastructureScore: 80 }),
  createCity('sg-sg', 'Singapore', 'Singapore', 5686000, 1.3521, 103.8198,
    { economicScore: 95, housingScore: 52, healthScore: 95, safetyScore: 98, educationScore: 95, transportationScore: 98, cultureScore: 82, governanceScore: 95, infrastructureScore: 98 }),
  createCity('kr-seo', 'Seoul', 'South Korea', 9776000, 37.5665, 126.9780,
    { economicScore: 88, housingScore: 42, healthScore: 92, safetyScore: 92, educationScore: 95, transportationScore: 95, cultureScore: 88, governanceScore: 85, infrastructureScore: 95 }),
  createCity('kr-bus', 'Busan', 'South Korea', 3400000, 35.1796, 129.0756,
    { economicScore: 78, housingScore: 58, healthScore: 88, safetyScore: 90, educationScore: 85, transportationScore: 88, cultureScore: 82, governanceScore: 82, infrastructureScore: 88 }),
  createCity('tw-tai', 'Taipei', 'Taiwan', 2646000, 25.0330, 121.5654,
    { economicScore: 82, housingScore: 48, healthScore: 92, safetyScore: 92, educationScore: 88, transportationScore: 92, cultureScore: 85, governanceScore: 82, infrastructureScore: 90 }),
  createCity('th-bkk', 'Bangkok', 'Thailand', 10539000, 13.7563, 100.5018,
    { economicScore: 72, housingScore: 72, healthScore: 78, safetyScore: 68, educationScore: 72, transportationScore: 75, cultureScore: 88, governanceScore: 58, infrastructureScore: 78 }),
  createCity('th-cm', 'Chiang Mai', 'Thailand', 131091, 18.7883, 98.9853,
    { economicScore: 62, housingScore: 85, healthScore: 75, safetyScore: 78, educationScore: 72, transportationScore: 55, cultureScore: 88, governanceScore: 62, infrastructureScore: 65 }),
  createCity('th-phu', 'Phuket', 'Thailand', 416582, 7.8804, 98.3923,
    { economicScore: 68, housingScore: 72, healthScore: 72, safetyScore: 72, educationScore: 62, transportationScore: 52, cultureScore: 82, governanceScore: 58, infrastructureScore: 62 }),
  createCity('vn-hcm', 'Ho Chi Minh City', 'Vietnam', 8993000, 10.8231, 106.6297,
    { economicScore: 72, housingScore: 68, healthScore: 68, safetyScore: 72, educationScore: 72, transportationScore: 58, cultureScore: 78, governanceScore: 55, infrastructureScore: 68 }),
  createCity('vn-han', 'Hanoi', 'Vietnam', 8054000, 21.0285, 105.8542,
    { economicScore: 68, housingScore: 72, healthScore: 68, safetyScore: 78, educationScore: 75, transportationScore: 55, cultureScore: 82, governanceScore: 58, infrastructureScore: 65 }),
  createCity('my-kl', 'Kuala Lumpur', 'Malaysia', 1982112, 3.1390, 101.6869,
    { economicScore: 78, housingScore: 68, healthScore: 82, safetyScore: 72, educationScore: 78, transportationScore: 82, cultureScore: 78, governanceScore: 68, infrastructureScore: 85 }),
  createCity('id-jak', 'Jakarta', 'Indonesia', 10560000, -6.2088, 106.8456,
    { economicScore: 72, housingScore: 62, healthScore: 65, safetyScore: 62, educationScore: 68, transportationScore: 55, cultureScore: 75, governanceScore: 55, infrastructureScore: 65 }),
  createCity('id-bal', 'Bali', 'Indonesia', 4225000, -8.3405, 115.0920,
    { economicScore: 62, housingScore: 75, healthScore: 68, safetyScore: 75, educationScore: 58, transportationScore: 48, cultureScore: 92, governanceScore: 55, infrastructureScore: 58 }),
  createCity('ph-man', 'Manila', 'Philippines', 1846513, 14.5995, 120.9842,
    { economicScore: 65, housingScore: 58, healthScore: 62, safetyScore: 52, educationScore: 72, transportationScore: 48, cultureScore: 78, governanceScore: 48, infrastructureScore: 55 }),
  createCity('in-mum', 'Mumbai', 'India', 20411000, 19.0760, 72.8777,
    { economicScore: 75, housingScore: 35, healthScore: 62, safetyScore: 58, educationScore: 72, transportationScore: 65, cultureScore: 85, governanceScore: 52, infrastructureScore: 62 }),
  createCity('in-del', 'New Delhi', 'India', 16787941, 28.6139, 77.2090,
    { economicScore: 72, housingScore: 42, healthScore: 58, safetyScore: 52, educationScore: 78, transportationScore: 72, cultureScore: 85, governanceScore: 55, infrastructureScore: 65 }),
  createCity('in-ban', 'Bangalore', 'India', 12327000, 12.9716, 77.5946,
    { economicScore: 82, housingScore: 52, healthScore: 68, safetyScore: 65, educationScore: 82, transportationScore: 55, cultureScore: 78, governanceScore: 62, infrastructureScore: 68 }),

  // ===== EUROPE - Major Cities =====
  createCity('uk-lon', 'London', 'United Kingdom', 8982000, 51.5074, -0.1278,
    { economicScore: 92, housingScore: 28, healthScore: 88, safetyScore: 72, educationScore: 92, transportationScore: 95, cultureScore: 98, governanceScore: 82, infrastructureScore: 92 }),
  createCity('uk-man', 'Manchester', 'United Kingdom', 547627, 53.4808, -2.2426,
    { economicScore: 78, housingScore: 62, healthScore: 82, safetyScore: 62, educationScore: 85, transportationScore: 82, cultureScore: 88, governanceScore: 75, infrastructureScore: 82 }),
  createCity('uk-edi', 'Edinburgh', 'United Kingdom', 524930, 55.9533, -3.1883,
    { economicScore: 78, housingScore: 55, healthScore: 88, safetyScore: 78, educationScore: 92, transportationScore: 78, cultureScore: 92, governanceScore: 82, infrastructureScore: 82 }),
  createCity('fr-par', 'Paris', 'France', 2161000, 48.8566, 2.3522,
    { economicScore: 88, housingScore: 32, healthScore: 92, safetyScore: 62, educationScore: 90, transportationScore: 95, cultureScore: 98, governanceScore: 78, infrastructureScore: 92 }),
  createCity('fr-nic', 'Nice', 'France', 342669, 43.7102, 7.2620,
    { economicScore: 75, housingScore: 48, healthScore: 88, safetyScore: 68, educationScore: 78, transportationScore: 72, cultureScore: 88, governanceScore: 75, infrastructureScore: 78 }),
  createCity('fr-lyo', 'Lyon', 'France', 516092, 45.7640, 4.8357,
    { economicScore: 78, housingScore: 58, healthScore: 90, safetyScore: 72, educationScore: 85, transportationScore: 85, cultureScore: 88, governanceScore: 78, infrastructureScore: 85 }),
  createCity('de-ber', 'Berlin', 'Germany', 3645000, 52.5200, 13.4050,
    { economicScore: 78, housingScore: 62, healthScore: 92, safetyScore: 78, educationScore: 88, transportationScore: 92, cultureScore: 95, governanceScore: 88, infrastructureScore: 90 }),
  createCity('de-mun', 'Munich', 'Germany', 1472000, 48.1351, 11.5820,
    { economicScore: 92, housingScore: 42, healthScore: 95, safetyScore: 88, educationScore: 92, transportationScore: 92, cultureScore: 90, governanceScore: 92, infrastructureScore: 95 }),
  createCity('de-fra', 'Frankfurt', 'Germany', 753056, 50.1109, 8.6821,
    { economicScore: 92, housingScore: 48, healthScore: 92, safetyScore: 78, educationScore: 85, transportationScore: 92, cultureScore: 82, governanceScore: 88, infrastructureScore: 92 }),
  createCity('de-ham', 'Hamburg', 'Germany', 1841179, 53.5511, 9.9937,
    { economicScore: 85, housingScore: 52, healthScore: 92, safetyScore: 75, educationScore: 88, transportationScore: 88, cultureScore: 88, governanceScore: 88, infrastructureScore: 90 }),
  createCity('nl-ams', 'Amsterdam', 'Netherlands', 872680, 52.3676, 4.9041,
    { economicScore: 88, housingScore: 35, healthScore: 92, safetyScore: 78, educationScore: 90, transportationScore: 95, cultureScore: 95, governanceScore: 92, infrastructureScore: 92 }),
  createCity('be-bru', 'Brussels', 'Belgium', 1209000, 50.8503, 4.3517,
    { economicScore: 82, housingScore: 58, healthScore: 90, safetyScore: 62, educationScore: 85, transportationScore: 88, cultureScore: 88, governanceScore: 78, infrastructureScore: 88 }),
  createCity('es-mad', 'Madrid', 'Spain', 3223000, 40.4168, -3.7038,
    { economicScore: 78, housingScore: 58, healthScore: 92, safetyScore: 78, educationScore: 82, transportationScore: 92, cultureScore: 92, governanceScore: 72, infrastructureScore: 88 }),
  createCity('es-bcn', 'Barcelona', 'Spain', 1620000, 41.3851, 2.1734,
    { economicScore: 75, housingScore: 48, healthScore: 90, safetyScore: 68, educationScore: 82, transportationScore: 90, cultureScore: 95, governanceScore: 72, infrastructureScore: 88 }),
  createCity('pt-lis', 'Lisbon', 'Portugal', 544851, 38.7223, -9.1393,
    { economicScore: 72, housingScore: 55, healthScore: 88, safetyScore: 82, educationScore: 78, transportationScore: 82, cultureScore: 90, governanceScore: 75, infrastructureScore: 78 }),
  createCity('pt-por', 'Porto', 'Portugal', 237591, 41.1579, -8.6291,
    { economicScore: 68, housingScore: 62, healthScore: 85, safetyScore: 85, educationScore: 78, transportationScore: 78, cultureScore: 88, governanceScore: 75, infrastructureScore: 75 }),
  createCity('it-rom', 'Rome', 'Italy', 2873000, 41.9028, 12.4964,
    { economicScore: 72, housingScore: 55, healthScore: 88, safetyScore: 65, educationScore: 78, transportationScore: 72, cultureScore: 98, governanceScore: 58, infrastructureScore: 72 }),
  createCity('it-mil', 'Milan', 'Italy', 1352000, 45.4642, 9.1900,
    { economicScore: 85, housingScore: 48, healthScore: 90, safetyScore: 72, educationScore: 85, transportationScore: 88, cultureScore: 92, governanceScore: 68, infrastructureScore: 88 }),
  createCity('it-flo', 'Florence', 'Italy', 382258, 43.7696, 11.2558,
    { economicScore: 72, housingScore: 52, healthScore: 88, safetyScore: 75, educationScore: 82, transportationScore: 72, cultureScore: 98, governanceScore: 65, infrastructureScore: 75 }),
  createCity('it-ven', 'Venice', 'Italy', 261905, 45.4408, 12.3155,
    { economicScore: 68, housingScore: 42, healthScore: 85, safetyScore: 82, educationScore: 78, transportationScore: 65, cultureScore: 98, governanceScore: 62, infrastructureScore: 62 }),
  createCity('at-vie', 'Vienna', 'Austria', 1897000, 48.2082, 16.3738,
    { economicScore: 85, housingScore: 58, healthScore: 95, safetyScore: 88, educationScore: 92, transportationScore: 95, cultureScore: 98, governanceScore: 92, infrastructureScore: 95 }),
  createCity('ch-zur', 'Zurich', 'Switzerland', 402762, 47.3769, 8.5417,
    { economicScore: 98, housingScore: 32, healthScore: 98, safetyScore: 95, educationScore: 95, transportationScore: 95, cultureScore: 88, governanceScore: 95, infrastructureScore: 98 }),
  createCity('ch-gen', 'Geneva', 'Switzerland', 201818, 46.2044, 6.1432,
    { economicScore: 95, housingScore: 28, healthScore: 98, safetyScore: 92, educationScore: 92, transportationScore: 92, cultureScore: 85, governanceScore: 95, infrastructureScore: 95 }),
  createCity('se-sto', 'Stockholm', 'Sweden', 975904, 59.3293, 18.0686,
    { economicScore: 88, housingScore: 45, healthScore: 95, safetyScore: 78, educationScore: 92, transportationScore: 92, cultureScore: 88, governanceScore: 92, infrastructureScore: 92 }),
  createCity('no-osl', 'Oslo', 'Norway', 693494, 59.9139, 10.7522,
    { economicScore: 92, housingScore: 38, healthScore: 95, safetyScore: 85, educationScore: 92, transportationScore: 88, cultureScore: 85, governanceScore: 95, infrastructureScore: 92 }),
  createCity('dk-cop', 'Copenhagen', 'Denmark', 794128, 55.6761, 12.5683,
    { economicScore: 88, housingScore: 42, healthScore: 95, safetyScore: 82, educationScore: 92, transportationScore: 95, cultureScore: 90, governanceScore: 95, infrastructureScore: 95 }),
  createCity('fi-hel', 'Helsinki', 'Finland', 656229, 60.1699, 24.9384,
    { economicScore: 85, housingScore: 52, healthScore: 95, safetyScore: 92, educationScore: 98, transportationScore: 88, cultureScore: 85, governanceScore: 95, infrastructureScore: 92 }),
  createCity('ie-dub', 'Dublin', 'Ireland', 544107, 53.3498, -6.2603,
    { economicScore: 88, housingScore: 35, healthScore: 88, safetyScore: 78, educationScore: 88, transportationScore: 78, cultureScore: 90, governanceScore: 82, infrastructureScore: 82 }),
  createCity('cz-pra', 'Prague', 'Czech Republic', 1309000, 50.0755, 14.4378,
    { economicScore: 78, housingScore: 58, healthScore: 88, safetyScore: 85, educationScore: 85, transportationScore: 88, cultureScore: 92, governanceScore: 78, infrastructureScore: 85 }),
  createCity('pl-war', 'Warsaw', 'Poland', 1790658, 52.2297, 21.0122,
    { economicScore: 78, housingScore: 62, healthScore: 82, safetyScore: 82, educationScore: 82, transportationScore: 82, cultureScore: 82, governanceScore: 72, infrastructureScore: 82 }),
  createCity('hu-bud', 'Budapest', 'Hungary', 1752286, 47.4979, 19.0402,
    { economicScore: 72, housingScore: 68, healthScore: 78, safetyScore: 78, educationScore: 82, transportationScore: 85, cultureScore: 88, governanceScore: 65, infrastructureScore: 78 }),
  createCity('gr-ath', 'Athens', 'Greece', 664046, 37.9838, 23.7275,
    { economicScore: 65, housingScore: 62, healthScore: 82, safetyScore: 72, educationScore: 78, transportationScore: 75, cultureScore: 95, governanceScore: 58, infrastructureScore: 72 }),
  createCity('tr-ist', 'Istanbul', 'Turkey', 15460000, 41.0082, 28.9784,
    { economicScore: 72, housingScore: 62, healthScore: 75, safetyScore: 62, educationScore: 75, transportationScore: 78, cultureScore: 92, governanceScore: 55, infrastructureScore: 78 }),
  createCity('ru-mos', 'Moscow', 'Russia', 12537954, 55.7558, 37.6173,
    { economicScore: 78, housingScore: 55, healthScore: 75, safetyScore: 68, educationScore: 85, transportationScore: 92, cultureScore: 88, governanceScore: 52, infrastructureScore: 85 }),

  // ===== MIDDLE EAST =====
  createCity('ae-dub', 'Dubai', 'United Arab Emirates', 3331000, 25.2048, 55.2708,
    { economicScore: 92, housingScore: 58, healthScore: 88, safetyScore: 95, educationScore: 82, transportationScore: 88, cultureScore: 82, governanceScore: 78, infrastructureScore: 95 }),
  createCity('ae-ad', 'Abu Dhabi', 'United Arab Emirates', 1483000, 24.4539, 54.3773,
    { economicScore: 90, housingScore: 62, healthScore: 88, safetyScore: 95, educationScore: 85, transportationScore: 82, cultureScore: 78, governanceScore: 82, infrastructureScore: 92 }),
  createCity('il-tlv', 'Tel Aviv', 'Israel', 460613, 32.0853, 34.7818,
    { economicScore: 88, housingScore: 28, healthScore: 92, safetyScore: 68, educationScore: 88, transportationScore: 78, cultureScore: 88, governanceScore: 72, infrastructureScore: 85 }),
  createCity('qa-doh', 'Doha', 'Qatar', 2382000, 25.2854, 51.5310,
    { economicScore: 92, housingScore: 62, healthScore: 85, safetyScore: 95, educationScore: 78, transportationScore: 78, cultureScore: 72, governanceScore: 75, infrastructureScore: 92 }),
  createCity('sa-riy', 'Riyadh', 'Saudi Arabia', 7676654, 24.7136, 46.6753,
    { economicScore: 85, housingScore: 68, healthScore: 82, safetyScore: 88, educationScore: 75, transportationScore: 72, cultureScore: 65, governanceScore: 70, infrastructureScore: 85 }),
  createCity('sa-jed', 'Jeddah', 'Saudi Arabia', 4697000, 21.4858, 39.1925,
    { economicScore: 78, housingScore: 65, healthScore: 78, safetyScore: 85, educationScore: 72, transportationScore: 68, cultureScore: 72, governanceScore: 68, infrastructureScore: 80 }),
  createCity('kw-kwc', 'Kuwait City', 'Kuwait', 3114553, 29.3759, 47.9774,
    { economicScore: 85, housingScore: 62, healthScore: 82, safetyScore: 88, educationScore: 75, transportationScore: 72, cultureScore: 68, governanceScore: 72, infrastructureScore: 85 }),
  createCity('iq-bag', 'Baghdad', 'Iraq', 8126755, 33.3152, 44.3661,
    { economicScore: 52, housingScore: 55, healthScore: 52, safetyScore: 35, educationScore: 55, transportationScore: 45, cultureScore: 75, governanceScore: 38, infrastructureScore: 48 }),
  createCity('ir-teh', 'Tehran', 'Iran', 9259000, 35.6892, 51.3890,
    { economicScore: 62, housingScore: 58, healthScore: 72, safetyScore: 68, educationScore: 75, transportationScore: 68, cultureScore: 82, governanceScore: 45, infrastructureScore: 70 }),
  createCity('tr-ank', 'Ankara', 'Turkey', 5503985, 39.9334, 32.8597,
    { economicScore: 68, housingScore: 68, healthScore: 75, safetyScore: 72, educationScore: 78, transportationScore: 75, cultureScore: 78, governanceScore: 58, infrastructureScore: 78 }),
  createCity('jo-amm', 'Amman', 'Jordan', 4007526, 31.9454, 35.9284,
    { economicScore: 62, housingScore: 62, healthScore: 72, safetyScore: 78, educationScore: 72, transportationScore: 55, cultureScore: 75, governanceScore: 62, infrastructureScore: 68 }),
  createCity('bh-man', 'Manama', 'Bahrain', 689000, 26.2285, 50.5860,
    { economicScore: 82, housingScore: 65, healthScore: 80, safetyScore: 88, educationScore: 75, transportationScore: 70, cultureScore: 70, governanceScore: 72, infrastructureScore: 82 }),
  createCity('om-mus', 'Muscat', 'Oman', 1560000, 23.5880, 58.3829,
    { economicScore: 78, housingScore: 68, healthScore: 80, safetyScore: 92, educationScore: 72, transportationScore: 68, cultureScore: 72, governanceScore: 78, infrastructureScore: 82 }),

  // ===== OCEANIA =====
  createCity('au-syd', 'Sydney', 'Australia', 5312000, -33.8688, 151.2093,
    { economicScore: 85, housingScore: 35, healthScore: 92, safetyScore: 82, educationScore: 90, transportationScore: 82, cultureScore: 88, governanceScore: 85, infrastructureScore: 88 }),
  createCity('au-mel', 'Melbourne', 'Australia', 5078000, -37.8136, 144.9631,
    { economicScore: 82, housingScore: 42, healthScore: 92, safetyScore: 78, educationScore: 92, transportationScore: 85, cultureScore: 92, governanceScore: 85, infrastructureScore: 88 }),
  createCity('au-bri', 'Brisbane', 'Australia', 2514000, -27.4698, 153.0251,
    { economicScore: 78, housingScore: 55, healthScore: 88, safetyScore: 78, educationScore: 85, transportationScore: 72, cultureScore: 78, governanceScore: 82, infrastructureScore: 82 }),
  createCity('au-per', 'Perth', 'Australia', 2085973, -31.9505, 115.8605,
    { economicScore: 82, housingScore: 58, healthScore: 88, safetyScore: 82, educationScore: 85, transportationScore: 68, cultureScore: 75, governanceScore: 85, infrastructureScore: 82 }),
  createCity('nz-auk', 'Auckland', 'New Zealand', 1657000, -36.8509, 174.7645,
    { economicScore: 78, housingScore: 42, healthScore: 90, safetyScore: 82, educationScore: 88, transportationScore: 72, cultureScore: 82, governanceScore: 88, infrastructureScore: 82 }),
  createCity('nz-wel', 'Wellington', 'New Zealand', 215400, -41.2865, 174.7762,
    { economicScore: 75, housingScore: 52, healthScore: 92, safetyScore: 88, educationScore: 88, transportationScore: 75, cultureScore: 85, governanceScore: 92, infrastructureScore: 82 }),

  // ===== AMERICAS (Non-US) =====
  createCity('ca-tor', 'Toronto', 'Canada', 2731571, 43.6532, -79.3832,
    { economicScore: 85, housingScore: 38, healthScore: 92, safetyScore: 78, educationScore: 88, transportationScore: 85, cultureScore: 88, governanceScore: 85, infrastructureScore: 88 }),
  createCity('ca-van', 'Vancouver', 'Canada', 2581000, 49.2827, -123.1207,
    { economicScore: 82, housingScore: 28, healthScore: 92, safetyScore: 78, educationScore: 88, transportationScore: 82, cultureScore: 88, governanceScore: 88, infrastructureScore: 85 }),
  createCity('ca-mon', 'Montreal', 'Canada', 1762949, 45.5017, -73.5673,
    { economicScore: 78, housingScore: 58, healthScore: 90, safetyScore: 75, educationScore: 88, transportationScore: 88, cultureScore: 92, governanceScore: 82, infrastructureScore: 85 }),
  createCity('ca-cal', 'Calgary', 'Canada', 1239220, 51.0447, -114.0719,
    { economicScore: 82, housingScore: 62, healthScore: 90, safetyScore: 82, educationScore: 85, transportationScore: 72, cultureScore: 75, governanceScore: 85, infrastructureScore: 82 }),
  createCity('ca-ott', 'Ottawa', 'Canada', 994837, 45.4215, -75.6972,
    { economicScore: 82, housingScore: 58, healthScore: 92, safetyScore: 85, educationScore: 90, transportationScore: 78, cultureScore: 78, governanceScore: 92, infrastructureScore: 85 }),
  createCity('mx-mex', 'Mexico City', 'Mexico', 21581000, 19.4326, -99.1332,
    { economicScore: 72, housingScore: 62, healthScore: 72, safetyScore: 45, educationScore: 72, transportationScore: 72, cultureScore: 92, governanceScore: 52, infrastructureScore: 72 }),
  createCity('mx-can', 'Cancun', 'Mexico', 888797, 21.1619, -86.8515,
    { economicScore: 68, housingScore: 68, healthScore: 72, safetyScore: 58, educationScore: 62, transportationScore: 52, cultureScore: 78, governanceScore: 52, infrastructureScore: 65 }),
  createCity('br-sao', 'Sao Paulo', 'Brazil', 12325000, -23.5505, -46.6333,
    { economicScore: 75, housingScore: 52, healthScore: 72, safetyScore: 42, educationScore: 72, transportationScore: 68, cultureScore: 88, governanceScore: 52, infrastructureScore: 72 }),
  createCity('br-rio', 'Rio de Janeiro', 'Brazil', 6748000, -22.9068, -43.1729,
    { economicScore: 68, housingScore: 55, healthScore: 68, safetyScore: 35, educationScore: 68, transportationScore: 62, cultureScore: 92, governanceScore: 48, infrastructureScore: 65 }),
  createCity('ar-bue', 'Buenos Aires', 'Argentina', 3075646, -34.6037, -58.3816,
    { economicScore: 65, housingScore: 62, healthScore: 78, safetyScore: 55, educationScore: 82, transportationScore: 78, cultureScore: 92, governanceScore: 52, infrastructureScore: 72 }),
  createCity('cl-san', 'Santiago', 'Chile', 5614000, -33.4489, -70.6693,
    { economicScore: 72, housingScore: 55, healthScore: 82, safetyScore: 62, educationScore: 78, transportationScore: 78, cultureScore: 78, governanceScore: 68, infrastructureScore: 75 }),
  createCity('co-bog', 'Bogota', 'Colombia', 7181000, 4.7110, -74.0721,
    { economicScore: 68, housingScore: 62, healthScore: 72, safetyScore: 48, educationScore: 75, transportationScore: 68, cultureScore: 78, governanceScore: 55, infrastructureScore: 68 }),
  createCity('co-med', 'Medellin', 'Colombia', 2569007, 6.2442, -75.5812,
    { economicScore: 68, housingScore: 72, healthScore: 75, safetyScore: 55, educationScore: 72, transportationScore: 75, cultureScore: 82, governanceScore: 58, infrastructureScore: 72 }),
  createCity('pe-lim', 'Lima', 'Peru', 10882757, -12.0464, -77.0428,
    { economicScore: 65, housingScore: 58, healthScore: 68, safetyScore: 48, educationScore: 72, transportationScore: 55, cultureScore: 82, governanceScore: 52, infrastructureScore: 62 }),
  createCity('cr-sj', 'San Jose', 'Costa Rica', 339588, 9.9281, -84.0907,
    { economicScore: 68, housingScore: 68, healthScore: 82, safetyScore: 62, educationScore: 78, transportationScore: 52, cultureScore: 72, governanceScore: 72, infrastructureScore: 65 }),
  createCity('pa-pan', 'Panama City', 'Panama', 880691, 8.9824, -79.5199,
    { economicScore: 75, housingScore: 62, healthScore: 75, safetyScore: 58, educationScore: 72, transportationScore: 58, cultureScore: 72, governanceScore: 62, infrastructureScore: 72 }),

  // ===== AFRICA =====
  createCity('za-cpt', 'Cape Town', 'South Africa', 4618000, -33.9249, 18.4241,
    { economicScore: 68, housingScore: 58, healthScore: 72, safetyScore: 42, educationScore: 72, transportationScore: 55, cultureScore: 85, governanceScore: 62, infrastructureScore: 68 }),
  createCity('za-jhb', 'Johannesburg', 'South Africa', 5635000, -26.2041, 28.0473,
    { economicScore: 72, housingScore: 55, healthScore: 68, safetyScore: 35, educationScore: 72, transportationScore: 58, cultureScore: 78, governanceScore: 55, infrastructureScore: 68 }),
  createCity('eg-cai', 'Cairo', 'Egypt', 20901000, 30.0444, 31.2357,
    { economicScore: 62, housingScore: 65, healthScore: 62, safetyScore: 58, educationScore: 68, transportationScore: 58, cultureScore: 92, governanceScore: 48, infrastructureScore: 62 }),
  createCity('ma-mar', 'Marrakech', 'Morocco', 928850, 31.6295, -7.9811,
    { economicScore: 58, housingScore: 72, healthScore: 65, safetyScore: 72, educationScore: 58, transportationScore: 52, cultureScore: 92, governanceScore: 55, infrastructureScore: 58 }),
  createCity('ke-nai', 'Nairobi', 'Kenya', 4397073, -1.2921, 36.8219,
    { economicScore: 62, housingScore: 55, healthScore: 58, safetyScore: 45, educationScore: 68, transportationScore: 48, cultureScore: 72, governanceScore: 52, infrastructureScore: 55 }),
  createCity('ng-lag', 'Lagos', 'Nigeria', 15387639, 6.5244, 3.3792,
    { economicScore: 65, housingScore: 42, healthScore: 48, safetyScore: 38, educationScore: 55, transportationScore: 35, cultureScore: 78, governanceScore: 42, infrastructureScore: 45 }),
  createCity('cd-kin', 'Kinshasa', 'DR Congo', 17071000, -4.4419, 15.2663,
    { economicScore: 42, housingScore: 45, healthScore: 38, safetyScore: 35, educationScore: 42, transportationScore: 28, cultureScore: 72, governanceScore: 32, infrastructureScore: 35 }),
  createCity('et-add', 'Addis Ababa', 'Ethiopia', 5227794, 9.0320, 38.7493,
    { economicScore: 52, housingScore: 55, healthScore: 52, safetyScore: 58, educationScore: 55, transportationScore: 45, cultureScore: 78, governanceScore: 48, infrastructureScore: 52 }),
  createCity('ao-lnd', 'Luanda', 'Angola', 8952496, -8.8390, 13.2894,
    { economicScore: 58, housingScore: 35, healthScore: 45, safetyScore: 42, educationScore: 48, transportationScore: 38, cultureScore: 68, governanceScore: 38, infrastructureScore: 45 }),
  createCity('tz-dar', 'Dar es Salaam', 'Tanzania', 7404689, -6.7924, 39.2083,
    { economicScore: 52, housingScore: 52, healthScore: 48, safetyScore: 55, educationScore: 52, transportationScore: 38, cultureScore: 72, governanceScore: 48, infrastructureScore: 48 }),
  createCity('ma-cas', 'Casablanca', 'Morocco', 3712000, 33.5731, -7.5898,
    { economicScore: 65, housingScore: 62, healthScore: 65, safetyScore: 68, educationScore: 62, transportationScore: 58, cultureScore: 82, governanceScore: 55, infrastructureScore: 65 }),
  createCity('gh-acc', 'Accra', 'Ghana', 2557000, 5.6037, -0.1870,
    { economicScore: 58, housingScore: 55, healthScore: 55, safetyScore: 62, educationScore: 62, transportationScore: 42, cultureScore: 75, governanceScore: 55, infrastructureScore: 52 }),
  createCity('dz-alg', 'Algiers', 'Algeria', 3415811, 36.7538, 3.0588,
    { economicScore: 55, housingScore: 58, healthScore: 62, safetyScore: 58, educationScore: 62, transportationScore: 55, cultureScore: 75, governanceScore: 48, infrastructureScore: 58 }),
  createCity('eg-alx', 'Alexandria', 'Egypt', 5281000, 31.2001, 29.9187,
    { economicScore: 58, housingScore: 62, healthScore: 58, safetyScore: 55, educationScore: 65, transportationScore: 52, cultureScore: 85, governanceScore: 48, infrastructureScore: 58 }),
  createCity('tn-tun', 'Tunis', 'Tunisia', 2363000, 36.8065, 10.1815,
    { economicScore: 55, housingScore: 62, healthScore: 65, safetyScore: 62, educationScore: 65, transportationScore: 55, cultureScore: 82, governanceScore: 52, infrastructureScore: 58 }),
  createCity('sd-krt', 'Khartoum', 'Sudan', 6160000, 15.5007, 32.5599,
    { economicScore: 42, housingScore: 52, healthScore: 42, safetyScore: 42, educationScore: 48, transportationScore: 35, cultureScore: 68, governanceScore: 35, infrastructureScore: 42 }),
  createCity('sn-dak', 'Dakar', 'Senegal', 3137196, 14.7167, -17.4677,
    { economicScore: 55, housingScore: 55, healthScore: 55, safetyScore: 62, educationScore: 58, transportationScore: 48, cultureScore: 78, governanceScore: 55, infrastructureScore: 52 }),
  createCity('ci-abj', 'Abidjan', 'Ivory Coast', 5515000, 5.3600, -4.0083,
    { economicScore: 58, housingScore: 52, healthScore: 52, safetyScore: 52, educationScore: 55, transportationScore: 45, cultureScore: 75, governanceScore: 48, infrastructureScore: 52 }),
  createCity('cm-yao', 'Yaounde', 'Cameroon', 4100000, 3.8480, 11.5021,
    { economicScore: 48, housingScore: 55, healthScore: 48, safetyScore: 52, educationScore: 55, transportationScore: 38, cultureScore: 72, governanceScore: 45, infrastructureScore: 48 }),
  createCity('ug-kam', 'Kampala', 'Uganda', 3652000, 0.3476, 32.5825,
    { economicScore: 52, housingScore: 52, healthScore: 52, safetyScore: 55, educationScore: 58, transportationScore: 42, cultureScore: 72, governanceScore: 48, infrastructureScore: 50 }),
  createCity('rw-kig', 'Kigali', 'Rwanda', 1745000, -1.9403, 29.8739,
    { economicScore: 58, housingScore: 58, healthScore: 62, safetyScore: 82, educationScore: 62, transportationScore: 55, cultureScore: 72, governanceScore: 72, infrastructureScore: 62 }),

  // ===== MORE POPULAR TOURIST DESTINATIONS =====
  createCity('mc-mon', 'Monaco', 'Monaco', 39242, 43.7384, 7.4246,
    { economicScore: 98, housingScore: 15, healthScore: 95, safetyScore: 98, educationScore: 85, transportationScore: 72, cultureScore: 85, governanceScore: 88, infrastructureScore: 92 }),
  createCity('mt-val', 'Valletta', 'Malta', 5827, 35.8989, 14.5146,
    { economicScore: 72, housingScore: 62, healthScore: 85, safetyScore: 88, educationScore: 78, transportationScore: 68, cultureScore: 88, governanceScore: 75, infrastructureScore: 75 }),
  createCity('cy-nic', 'Nicosia', 'Cyprus', 341900, 35.1856, 33.3823,
    { economicScore: 72, housingScore: 65, healthScore: 82, safetyScore: 85, educationScore: 78, transportationScore: 58, cultureScore: 78, governanceScore: 72, infrastructureScore: 72 }),
  createCity('hr-dub', 'Dubrovnik', 'Croatia', 42615, 42.6507, 18.0944,
    { economicScore: 65, housingScore: 55, healthScore: 82, safetyScore: 88, educationScore: 75, transportationScore: 58, cultureScore: 95, governanceScore: 72, infrastructureScore: 72 }),
  createCity('is-rey', 'Reykjavik', 'Iceland', 131136, 64.1466, -21.9426,
    { economicScore: 82, housingScore: 48, healthScore: 95, safetyScore: 98, educationScore: 92, transportationScore: 68, cultureScore: 88, governanceScore: 95, infrastructureScore: 85 }),
  createCity('lu-lux', 'Luxembourg City', 'Luxembourg', 124528, 49.6116, 6.1319,
    { economicScore: 95, housingScore: 38, healthScore: 92, safetyScore: 92, educationScore: 88, transportationScore: 85, cultureScore: 78, governanceScore: 92, infrastructureScore: 92 }),

  // ===== DIGITAL NOMAD & TOURISM HOTSPOTS =====
  // Vietnam - Additional cities (Ho Chi Minh and Hanoi already in Asia section)
  createCity('vn-dan', 'Da Nang', 'Vietnam', 1134310, 16.0544, 108.2022,
    { economicScore: 62, housingScore: 82, healthScore: 68, safetyScore: 78, educationScore: 65, transportationScore: 65, cultureScore: 78, governanceScore: 58, infrastructureScore: 72 }),
  createCity('vn-hoi', 'Hoi An', 'Vietnam', 152160, 15.8801, 108.3380,
    { economicScore: 55, housingScore: 85, healthScore: 65, safetyScore: 82, educationScore: 58, transportationScore: 52, cultureScore: 92, governanceScore: 58, infrastructureScore: 62 }),

  // Indonesia - Bali area towns
  createCity('id-cgu', 'Canggu', 'Indonesia', 35000, -8.6478, 115.1385,
    { economicScore: 62, housingScore: 72, healthScore: 58, safetyScore: 75, educationScore: 48, transportationScore: 42, cultureScore: 88, governanceScore: 52, infrastructureScore: 55 }),
  createCity('id-ubu', 'Ubud', 'Indonesia', 74320, -8.5069, 115.2625,
    { economicScore: 55, housingScore: 75, healthScore: 58, safetyScore: 78, educationScore: 52, transportationScore: 38, cultureScore: 95, governanceScore: 52, infrastructureScore: 52 }),

  // Thailand - More destinations (Chiang Mai and Phuket already in main section)
  createCity('th-ksm', 'Koh Samui', 'Thailand', 63000, 9.5120, 100.0136,
    { economicScore: 58, housingScore: 62, healthScore: 68, safetyScore: 78, educationScore: 52, transportationScore: 42, cultureScore: 82, governanceScore: 55, infrastructureScore: 58 }),
  createCity('th-kbi', 'Krabi', 'Thailand', 52867, 8.0863, 98.9063,
    { economicScore: 55, housingScore: 72, healthScore: 65, safetyScore: 78, educationScore: 52, transportationScore: 45, cultureScore: 82, governanceScore: 55, infrastructureScore: 55 }),

  // Mexico - More destinations
  createCity('mx-pdc', 'Playa del Carmen', 'Mexico', 304942, 20.6296, -87.0739,
    { economicScore: 65, housingScore: 65, healthScore: 68, safetyScore: 55, educationScore: 58, transportationScore: 52, cultureScore: 78, governanceScore: 52, infrastructureScore: 62 }),
  createCity('mx-tul', 'Tulum', 'Mexico', 46721, 20.2114, -87.4654,
    { economicScore: 62, housingScore: 55, healthScore: 62, safetyScore: 58, educationScore: 52, transportationScore: 42, cultureScore: 88, governanceScore: 52, infrastructureScore: 55 }),
  createCity('mx-oax', 'Oaxaca', 'Mexico', 270955, 17.0732, -96.7266,
    { economicScore: 55, housingScore: 78, healthScore: 65, safetyScore: 68, educationScore: 68, transportationScore: 48, cultureScore: 95, governanceScore: 55, infrastructureScore: 58 }),
  createCity('mx-pvr', 'Puerto Vallarta', 'Mexico', 275640, 20.6534, -105.2253,
    { economicScore: 62, housingScore: 68, healthScore: 68, safetyScore: 65, educationScore: 58, transportationScore: 52, cultureScore: 82, governanceScore: 55, infrastructureScore: 62 }),
  createCity('mx-gdl', 'Guadalajara', 'Mexico', 1495189, 20.6597, -103.3496,
    { economicScore: 72, housingScore: 72, healthScore: 72, safetyScore: 55, educationScore: 75, transportationScore: 68, cultureScore: 85, governanceScore: 58, infrastructureScore: 72 }),

  // Costa Rica
  createCity('cr-tam', 'Tamarindo', 'Costa Rica', 6000, 10.2995, -85.8372,
    { economicScore: 58, housingScore: 55, healthScore: 75, safetyScore: 72, educationScore: 55, transportationScore: 35, cultureScore: 72, governanceScore: 68, infrastructureScore: 52 }),
  createCity('cr-jac', 'Jaco', 'Costa Rica', 12000, 9.6167, -84.6294,
    { economicScore: 55, housingScore: 62, healthScore: 72, safetyScore: 65, educationScore: 52, transportationScore: 42, cultureScore: 68, governanceScore: 68, infrastructureScore: 55 }),
  createCity('cr-lib', 'Liberia', 'Costa Rica', 63612, 10.6333, -85.4333,
    { economicScore: 58, housingScore: 72, healthScore: 75, safetyScore: 72, educationScore: 62, transportationScore: 52, cultureScore: 65, governanceScore: 72, infrastructureScore: 62 }),

  // Eastern Europe - Digital Nomad Favorites
  createCity('ge-tbi', 'Tbilisi', 'Georgia', 1118035, 41.7151, 44.8271,
    { economicScore: 58, housingScore: 82, healthScore: 68, safetyScore: 78, educationScore: 72, transportationScore: 62, cultureScore: 88, governanceScore: 62, infrastructureScore: 68 }),
  createCity('ua-kyi', 'Kyiv', 'Ukraine', 2884000, 50.4501, 30.5234,
    { economicScore: 55, housingScore: 78, healthScore: 65, safetyScore: 35, educationScore: 78, transportationScore: 75, cultureScore: 85, governanceScore: 48, infrastructureScore: 72 }),
  createCity('al-tir', 'Tirana', 'Albania', 418495, 41.3275, 19.8187,
    { economicScore: 55, housingScore: 82, healthScore: 65, safetyScore: 78, educationScore: 68, transportationScore: 55, cultureScore: 75, governanceScore: 58, infrastructureScore: 62 }),
  createCity('me-pod', 'Podgorica', 'Montenegro', 150977, 42.4304, 19.2594,
    { economicScore: 55, housingScore: 75, healthScore: 68, safetyScore: 82, educationScore: 65, transportationScore: 48, cultureScore: 72, governanceScore: 62, infrastructureScore: 58 }),
  createCity('rs-bel', 'Belgrade', 'Serbia', 1166763, 44.7866, 20.4489,
    { economicScore: 62, housingScore: 78, healthScore: 72, safetyScore: 75, educationScore: 78, transportationScore: 68, cultureScore: 85, governanceScore: 58, infrastructureScore: 72 }),
  createCity('bg-sof', 'Sofia', 'Bulgaria', 1307439, 42.6977, 23.3219,
    { economicScore: 65, housingScore: 78, healthScore: 72, safetyScore: 78, educationScore: 78, transportationScore: 72, cultureScore: 78, governanceScore: 62, infrastructureScore: 72 }),
  createCity('ro-buc', 'Bucharest', 'Romania', 1883425, 44.4268, 26.1025,
    { economicScore: 68, housingScore: 75, healthScore: 72, safetyScore: 72, educationScore: 78, transportationScore: 72, cultureScore: 78, governanceScore: 58, infrastructureScore: 72 }),

  // More European hotspots (Budapest, Prague, Athens already in main Europe section)
  createCity('hr-spl', 'Split', 'Croatia', 178102, 43.5081, 16.4402,
    { economicScore: 62, housingScore: 55, healthScore: 82, safetyScore: 88, educationScore: 75, transportationScore: 62, cultureScore: 92, governanceScore: 72, infrastructureScore: 72 }),
  createCity('es-val', 'Valencia', 'Spain', 791413, 39.4699, -0.3763,
    { economicScore: 68, housingScore: 68, healthScore: 88, safetyScore: 78, educationScore: 82, transportationScore: 82, cultureScore: 88, governanceScore: 72, infrastructureScore: 82 }),
  createCity('pl-kra', 'Krakow', 'Poland', 779115, 50.0647, 19.9450,
    { economicScore: 68, housingScore: 72, healthScore: 78, safetyScore: 82, educationScore: 85, transportationScore: 78, cultureScore: 92, governanceScore: 72, infrastructureScore: 78 }),
  createCity('ee-tal', 'Tallinn', 'Estonia', 437619, 59.4370, 24.7536,
    { economicScore: 75, housingScore: 68, healthScore: 82, safetyScore: 88, educationScore: 88, transportationScore: 75, cultureScore: 82, governanceScore: 88, infrastructureScore: 85 }),

  // Caribbean & Central America
  createCity('pr-sju', 'San Juan', 'Puerto Rico', 318441, 18.4655, -66.1057,
    { economicScore: 62, housingScore: 58, healthScore: 75, safetyScore: 55, educationScore: 72, transportationScore: 52, cultureScore: 85, governanceScore: 55, infrastructureScore: 65 }),
  createCity('do-puj', 'Punta Cana', 'Dominican Republic', 100023, 18.5601, -68.3725,
    { economicScore: 58, housingScore: 62, healthScore: 62, safetyScore: 65, educationScore: 52, transportationScore: 42, cultureScore: 72, governanceScore: 52, infrastructureScore: 58 }),
  createCity('jm-kin', 'Kingston', 'Jamaica', 580000, 17.9714, -76.7936,
    { economicScore: 55, housingScore: 62, healthScore: 62, safetyScore: 42, educationScore: 65, transportationScore: 48, cultureScore: 88, governanceScore: 52, infrastructureScore: 55 }),
  createCity('bb-bgt', 'Bridgetown', 'Barbados', 110000, 13.0969, -59.6145,
    { economicScore: 68, housingScore: 55, healthScore: 78, safetyScore: 72, educationScore: 78, transportationScore: 55, cultureScore: 78, governanceScore: 72, infrastructureScore: 68 }),

  // South America
  createCity('ec-qui', 'Quito', 'Ecuador', 1978376, -0.1807, -78.4678,
    { economicScore: 58, housingScore: 72, healthScore: 72, safetyScore: 58, educationScore: 72, transportationScore: 62, cultureScore: 85, governanceScore: 55, infrastructureScore: 65 }),
  createCity('ec-cue', 'Cuenca', 'Ecuador', 636996, -2.9001, -79.0059,
    { economicScore: 55, housingScore: 82, healthScore: 72, safetyScore: 72, educationScore: 75, transportationScore: 52, cultureScore: 82, governanceScore: 62, infrastructureScore: 62 }),
  createCity('uy-mvd', 'Montevideo', 'Uruguay', 1381000, -34.9011, -56.1645,
    { economicScore: 68, housingScore: 65, healthScore: 82, safetyScore: 72, educationScore: 82, transportationScore: 68, cultureScore: 82, governanceScore: 78, infrastructureScore: 72 }),

  // Philippines
  createCity('ph-mnl', 'Manila', 'Philippines', 1846513, 14.5995, 120.9842,
    { economicScore: 62, housingScore: 55, healthScore: 62, safetyScore: 52, educationScore: 72, transportationScore: 45, cultureScore: 78, governanceScore: 48, infrastructureScore: 58 }),
  createCity('ph-ceb', 'Cebu City', 'Philippines', 964169, 10.3157, 123.8854,
    { economicScore: 58, housingScore: 68, healthScore: 62, safetyScore: 62, educationScore: 72, transportationScore: 48, cultureScore: 78, governanceScore: 52, infrastructureScore: 58 }),
  createCity('ph-bor', 'Boracay', 'Philippines', 32267, 11.9674, 121.9248,
    { economicScore: 52, housingScore: 58, healthScore: 55, safetyScore: 72, educationScore: 45, transportationScore: 35, cultureScore: 78, governanceScore: 52, infrastructureScore: 48 }),

  // Malaysia
  createCity('my-pen', 'Penang', 'Malaysia', 708127, 5.4141, 100.3288,
    { economicScore: 68, housingScore: 78, healthScore: 78, safetyScore: 78, educationScore: 75, transportationScore: 68, cultureScore: 85, governanceScore: 68, infrastructureScore: 75 }),
  createCity('my-lan', 'Langkawi', 'Malaysia', 99000, 6.3500, 99.8000,
    { economicScore: 58, housingScore: 68, healthScore: 72, safetyScore: 82, educationScore: 55, transportationScore: 42, cultureScore: 75, governanceScore: 65, infrastructureScore: 58 }),

  // Sri Lanka
  createCity('lk-col', 'Colombo', 'Sri Lanka', 752993, 6.9271, 79.8612,
    { economicScore: 55, housingScore: 68, healthScore: 72, safetyScore: 68, educationScore: 78, transportationScore: 52, cultureScore: 82, governanceScore: 52, infrastructureScore: 58 }),
  createCity('lk-gal', 'Galle', 'Sri Lanka', 93118, 6.0535, 80.2210,
    { economicScore: 52, housingScore: 72, healthScore: 68, safetyScore: 75, educationScore: 68, transportationScore: 45, cultureScore: 88, governanceScore: 55, infrastructureScore: 55 }),

  // Cambodia
  createCity('kh-pnh', 'Phnom Penh', 'Cambodia', 2129371, 11.5564, 104.9282,
    { economicScore: 55, housingScore: 78, healthScore: 52, safetyScore: 62, educationScore: 55, transportationScore: 42, cultureScore: 78, governanceScore: 45, infrastructureScore: 52 }),
  createCity('kh-rep', 'Siem Reap', 'Cambodia', 245494, 13.3671, 103.8448,
    { economicScore: 48, housingScore: 82, healthScore: 52, safetyScore: 72, educationScore: 48, transportationScore: 38, cultureScore: 95, governanceScore: 48, infrastructureScore: 48 }),
];

// Normalize string for search (remove accents, lowercase)
function normalizeForSearch(str: string): string {
  return str
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '') // Remove diacritics
    .replace(/[^a-z0-9\s]/g, '') // Remove special chars
    .trim();
}

// Common city name aliases
const CITY_ALIASES: Record<string, string[]> = {
  'nyc': ['new york city', 'new york'],
  'la': ['los angeles'],
  'sf': ['san francisco'],
  'dc': ['washington dc', 'washington d.c.'],
  'hk': ['hong kong'],
  'sao paulo': ['são paulo'],
  'munich': ['munchen', 'münchen'],
};

// Search cities by name or country
export function searchCities(query: string, limit: number = 20): CityData[] {
  if (!query || query.trim().length < 2) {
    return CITY_DATABASE.slice(0, limit);
  }
  
  const searchTerm = normalizeForSearch(query);
  
  // Check aliases first
  let expandedTerms = [searchTerm];
  for (const [alias, names] of Object.entries(CITY_ALIASES)) {
    if (searchTerm === alias || names.some(n => normalizeForSearch(n) === searchTerm)) {
      expandedTerms = [searchTerm, alias, ...names.map(normalizeForSearch)];
      break;
    }
  }
  
  const results = CITY_DATABASE.filter(city => {
    const normalizedName = normalizeForSearch(city.name);
    const normalizedCountry = normalizeForSearch(city.country);
    const normalizedRegion = city.region ? normalizeForSearch(city.region) : '';
    
    return expandedTerms.some(term => 
      normalizedName.includes(term) ||
      normalizedCountry.includes(term) ||
      normalizedRegion.includes(term)
    );
  });
  
  // Sort by relevance (exact matches first, then by population)
  results.sort((a, b) => {
    const aNormalized = normalizeForSearch(a.name);
    const bNormalized = normalizeForSearch(b.name);
    const aNameMatch = expandedTerms.some(term => aNormalized.startsWith(term));
    const bNameMatch = expandedTerms.some(term => bNormalized.startsWith(term));
    if (aNameMatch && !bNameMatch) return -1;
    if (!aNameMatch && bNameMatch) return 1;
    return b.population - a.population;
  });
  
  return results.slice(0, limit);
}

// Get city by ID
export function getCityById(id: string): CityData | undefined {
  return CITY_DATABASE.find(city => city.id === id);
}

// Get city by name (and optionally country)
export function getCityByName(name: string, country?: string): CityData | undefined {
  const searchName = name.toLowerCase().trim();
  const searchCountry = country?.toLowerCase().trim();
  
  return CITY_DATABASE.find(city => {
    const nameMatch = city.name.toLowerCase() === searchName;
    if (!searchCountry) return nameMatch;
    return nameMatch && city.country.toLowerCase() === searchCountry;
  });
}

// Get featured/popular cities
export function getFeaturedCities(limit: number = 12): CityData[] {
  const featured = ['sg-sg', 'jp-tok', 'uk-lon', 'fr-par', 'us-nyc', 'ae-dub', 
                    'nl-ams', 'at-vie', 'au-syd', 'ca-tor', 'de-ber', 'es-bcn'];
  return featured
    .map(id => getCityById(id))
    .filter((city): city is CityData => city !== undefined)
    .slice(0, limit);
}

// Get cities by country
export function getCitiesByCountry(country: string): CityData[] {
  const searchCountry = country.toLowerCase().trim();
  return CITY_DATABASE.filter(city => 
    city.country.toLowerCase() === searchCountry
  );
}

export const TOTAL_CITIES = CITY_DATABASE.length;
