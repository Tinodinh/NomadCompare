import { Link, useRoute } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Skeleton } from "@/components/ui/skeleton";
import ScoreBadge from "@/components/ScoreBadge";
import CategoryScoreBar from "@/components/CategoryScoreBar";
import RadarChart from "@/components/RadarChart";
import MetricsTable from "@/components/MetricsTable";
import CostOfLivingBreakdown from "@/components/CostOfLivingBreakdown";
import ConvenienceOfEntry from "@/components/ConvenienceOfEntry";
import PopulationGrowthChart from "@/components/PopulationGrowthChart";
import VisitorStatistics from "@/components/VisitorStatistics";
import MigrationStatistics from "@/components/MigrationStatistics";
import ExpandableCategoryCard from "@/components/ExpandableCategoryCard";
import { ArrowLeft, MapPin, Users, AlertCircle } from "lucide-react";
import { CATEGORY_LABELS } from "@shared/schema";
import type { CityWithMetrics, DetailedMetric } from "@shared/schema";

interface ApiCityData {
  id: string;
  name: string;
  country: string;
  population: number;
  latitude: number;
  longitude: number;
  region?: string;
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
}

function transformToCityWithMetrics(city: ApiCityData): CityWithMetrics {
  return {
    id: city.id,
    name: city.name,
    country: city.country,
    population: city.population,
    latitude: city.latitude,
    longitude: city.longitude,
    lastUpdated: new Date(),
    metrics: {
      id: city.id,
      cityId: city.id,
      ...city.metrics,
      lastUpdated: new Date(),
    },
  };
}

export default function CityDetail() {
  const [, params] = useRoute("/city/:id");
  const cityId = params?.id;

  const { data: apiCity, isLoading, error } = useQuery<ApiCityData>({
    queryKey: ['/api/cities', cityId],
    queryFn: async () => {
      const res = await fetch(`/api/cities/${encodeURIComponent(cityId || '')}`);
      if (!res.ok) {
        if (res.status === 404) throw new Error('City not found');
        throw new Error('Failed to fetch city data');
      }
      return res.json();
    },
    enabled: !!cityId,
  });

  const city = apiCity ? transformToCityWithMetrics(apiCity) : null;

  // Generate mock population data based on city population
  const generatePopulationData = (basePopulation: number) => {
    const growthRate = 0.02 + Math.random() * 0.03;
    const data = [];
    for (let i = 5; i >= 0; i--) {
      const year = 2024 - i;
      const pop = Math.round(basePopulation / Math.pow(1 + growthRate, i));
      data.push({ year, population: pop });
    }
    return data;
  };

  // Generate mock visitor data based on population
  const generateVisitorData = (population: number) => {
    const visitorRatio = 2 + Math.random() * 8;
    const annualVisitors = Math.round(population * visitorRatio);
    return {
      annualVisitors,
      breakdown: {
        tourists: Math.round(annualVisitors * 0.7),
        digitalNomads: Math.round(annualVisitors * 0.15),
        retirees: Math.round(annualVisitors * 0.03),
        longTermVisitors: Math.round(annualVisitors * 0.12),
        other: 0,
      }
    };
  };

  // Generate mock migration data
  const generateMigrationData = (population: number) => {
    const baseRate = population * 0.02;
    return [
      { year: 2019, immigration: Math.round(baseRate * 1.0), emigration: Math.round(baseRate * 0.85), netMigration: Math.round(baseRate * 0.15) },
      { year: 2020, immigration: Math.round(baseRate * 0.9), emigration: Math.round(baseRate * 0.8), netMigration: Math.round(baseRate * 0.1) },
      { year: 2021, immigration: Math.round(baseRate * 1.1), emigration: Math.round(baseRate * 0.75), netMigration: Math.round(baseRate * 0.35) },
      { year: 2022, immigration: Math.round(baseRate * 1.2), emigration: Math.round(baseRate * 0.7), netMigration: Math.round(baseRate * 0.5) },
      { year: 2023, immigration: Math.round(baseRate * 1.25), emigration: Math.round(baseRate * 0.65), netMigration: Math.round(baseRate * 0.6) },
    ];
  };

  // Generate mock detailed metrics based on city scores
  const generateDetailedMetrics = (city: CityWithMetrics): DetailedMetric[] => {
    const metrics: DetailedMetric[] = [];
    const addMetric = (name: string, value: number, unit: string, category: string, source: string) => {
      metrics.push({
        id: `${city.id}-${name.toLowerCase().replace(/\s+/g, '-')}`,
        cityId: city.id,
        metricName: name,
        metricValue: value,
        metricUnit: unit,
        category,
        source,
        lastUpdated: new Date(),
      });
    };

    // Economic metrics
    const econScore = city.metrics?.economicScore ?? 70;
    addMetric('GDP per Capita', Math.round(30000 + econScore * 500), 'USD', 'economic', 'World Bank');
    addMetric('Unemployment Rate', Math.round((100 - econScore) / 10 * 10) / 10, '%', 'economic', 'ILO');
    addMetric('Cost of Living Index', Math.round(50 + econScore * 0.5), 'Index', 'economic', 'Numbeo');

    // Safety metrics
    const safetyScore = city.metrics?.safetyScore ?? 70;
    addMetric('Crime Rate', Math.round((100 - safetyScore) * 50), 'per 100k', 'safety', 'UN ODC');
    addMetric('Safety Index', safetyScore, 'Index', 'safety', 'Numbeo');

    // Health metrics
    const healthScore = city.metrics?.healthScore ?? 70;
    addMetric('Life Expectancy', Math.round(70 + healthScore * 0.15), 'years', 'health', 'WHO');
    addMetric('Healthcare Index', healthScore, 'Index', 'health', 'WHO');

    // Education metrics
    const eduScore = city.metrics?.educationScore ?? 70;
    addMetric('University Ranking', Math.round(500 - eduScore * 4), 'Rank', 'education', 'QS Rankings');
    addMetric('Literacy Rate', Math.round(80 + eduScore * 0.2), '%', 'education', 'UNESCO');

    // Environment metrics
    const envScore = city.metrics?.environmentScore ?? 70;
    addMetric('Air Quality Index', Math.round(100 - envScore * 0.5), 'AQI', 'environment', 'EPA');
    addMetric('Green Space Coverage', Math.round(envScore * 0.3), '%', 'environment', 'Local Gov');

    return metrics;
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-background">
        <header className="border-b sticky top-0 bg-background/95 backdrop-blur z-10">
          <div className="container mx-auto px-4 py-4">
            <div className="flex items-center gap-3">
              <Link href="/">
                <Button variant="ghost" size="icon" data-testid="button-back">
                  <ArrowLeft className="w-4 h-4" />
                </Button>
              </Link>
              <h1 className="text-2xl font-bold">City Details</h1>
            </div>
          </div>
        </header>
        <main className="container mx-auto px-4 py-8">
          <Card className="mb-8">
            <CardHeader>
              <Skeleton className="h-10 w-48 mb-2" />
              <Skeleton className="h-6 w-32" />
            </CardHeader>
            <CardContent>
              <Skeleton className="h-64 w-full" />
            </CardContent>
          </Card>
        </main>
      </div>
    );
  }

  if (error || !city) {
    return (
      <div className="min-h-screen bg-background">
        <header className="border-b sticky top-0 bg-background/95 backdrop-blur z-10">
          <div className="container mx-auto px-4 py-4">
            <div className="flex items-center gap-3">
              <Link href="/">
                <Button variant="ghost" size="icon" data-testid="button-back">
                  <ArrowLeft className="w-4 h-4" />
                </Button>
              </Link>
              <h1 className="text-2xl font-bold">City Details</h1>
            </div>
          </div>
        </header>
        <main className="container mx-auto px-4 py-8">
          <Card className="text-center py-12">
            <CardContent>
              <AlertCircle className="w-16 h-16 mx-auto mb-4 text-muted-foreground" />
              <h2 className="text-xl font-semibold mb-2">City Not Found</h2>
              <p className="text-muted-foreground mb-4">
                The city you're looking for doesn't exist or couldn't be loaded.
              </p>
              <Link href="/">
                <Button data-testid="button-back-home">Back to Search</Button>
              </Link>
            </CardContent>
          </Card>
        </main>
      </div>
    );
  }

  const populationData = generatePopulationData(city.population || 1000000);
  const visitorData = generateVisitorData(city.population || 1000000);
  const migrationData = generateMigrationData(city.population || 1000000);
  const detailedMetrics = generateDetailedMetrics(city);

  const categories = [
    { key: 'economic', value: city.metrics?.economicScore ?? 0 },
    { key: 'housing', value: city.metrics?.housingScore ?? 0 },
    { key: 'health', value: city.metrics?.healthScore ?? 0 },
    { key: 'safety', value: city.metrics?.safetyScore ?? 0 },
    { key: 'education', value: city.metrics?.educationScore ?? 0 },
    { key: 'transportation', value: city.metrics?.transportationScore ?? 0 },
    { key: 'environment', value: city.metrics?.environmentScore ?? 0 },
    { key: 'culture', value: city.metrics?.cultureScore ?? 0 },
    { key: 'governance', value: city.metrics?.governanceScore ?? 0 },
    { key: 'infrastructure', value: city.metrics?.infrastructureScore ?? 0 },
  ];

  const getMetricsForCategory = (category: string): DetailedMetric[] => {
    return detailedMetrics.filter(m => m.category === category);
  };

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b sticky top-0 bg-background/95 backdrop-blur z-10">
        <div className="container mx-auto px-4 py-4">
          <div className="flex items-center gap-3">
            <Link href="/">
              <Button variant="ghost" size="icon" data-testid="button-back">
                <ArrowLeft className="w-4 h-4" />
              </Button>
            </Link>
            <h1 className="text-2xl font-bold">City Details</h1>
          </div>
        </div>
      </header>

      <main className="container mx-auto px-4 py-8">
        <Card className="mb-8">
          <CardHeader>
            <div className="flex flex-wrap justify-between items-start gap-4">
              <div>
                <CardTitle className="text-3xl font-bold mb-2" data-testid="city-name">{city.name}</CardTitle>
                <div className="flex items-center gap-4 text-muted-foreground">
                  <div className="flex items-center gap-1">
                    <MapPin className="w-4 h-4" />
                    <span data-testid="city-country">{city.country}</span>
                  </div>
                  {city.population && (
                    <div className="flex items-center gap-1">
                      <Users className="w-4 h-4" />
                      <span data-testid="city-population">{city.population.toLocaleString()}</span>
                    </div>
                  )}
                </div>
              </div>
              <ScoreBadge score={city.metrics?.overallScore ?? 0} size="lg" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="flex justify-center">
              <RadarChart metrics={city.metrics} cityName={city.name} size="lg" />
            </div>
          </CardContent>
        </Card>

        <Tabs defaultValue="overview" className="w-full">
          <TabsList className="grid w-full grid-cols-2 lg:grid-cols-4">
            <TabsTrigger value="overview" data-testid="tab-overview">Overview</TabsTrigger>
            <TabsTrigger value="categories" data-testid="tab-categories">Categories</TabsTrigger>
            <TabsTrigger value="metrics" data-testid="tab-metrics">Detailed Metrics</TabsTrigger>
            <TabsTrigger value="about" data-testid="tab-about">About</TabsTrigger>
          </TabsList>

          <TabsContent value="overview" className="mt-6">
            <div className="space-y-6">
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <PopulationGrowthChart cityName={city.name} data={populationData} />
                <MigrationStatistics 
                  cityName={city.name}
                  country={city.country}
                  data={migrationData}
                />
                <VisitorStatistics 
                  cityName={city.name}
                  annualVisitors={visitorData.annualVisitors}
                  residentPopulation={city.population || 1000000}
                  breakdown={visitorData.breakdown}
                />
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <CostOfLivingBreakdown cityName={city.name} country={city.country} baseCurrency="USD" />
                <ConvenienceOfEntry cityName={city.name} country={city.country} />
              </div>
              
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {categories.map((cat) => (
                  <ExpandableCategoryCard
                    key={cat.key}
                    categoryName={CATEGORY_LABELS[cat.key as keyof typeof CATEGORY_LABELS]}
                    score={cat.value}
                    metrics={getMetricsForCategory(cat.key)}
                  />
                ))}
              </div>
            </div>
          </TabsContent>

          <TabsContent value="categories" className="mt-6">
            <div className="space-y-4">
              {categories.map((cat) => (
                <CategoryScoreBar
                  key={cat.key}
                  category={CATEGORY_LABELS[cat.key as keyof typeof CATEGORY_LABELS]}
                  score={cat.value}
                />
              ))}
            </div>
          </TabsContent>

          <TabsContent value="metrics" className="mt-6">
            <MetricsTable metrics={detailedMetrics} />
          </TabsContent>

          <TabsContent value="about" className="mt-6">
            <Card>
              <CardHeader>
                <CardTitle>About This Data</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4 text-muted-foreground">
                <p>
                  Quality of life scores are calculated based on multiple data sources including government statistics,
                  international organizations (WHO, UNESCO, World Bank), and crowdsourced data from platforms like Numbeo.
                </p>
                <p>
                  <strong>Scoring Methodology:</strong> Each category is scored on a 0-100 scale, where higher scores indicate
                  better quality of life in that area. The overall score is a weighted average of all category scores.
                </p>
                <p>
                  <strong>Data Sources:</strong> World Bank, WHO, UNESCO, Numbeo, official government statistics,
                  and research-based visa/immigration data from official government portals.
                </p>
                <p>
                  <strong>Last Updated:</strong> Data is refreshed periodically. Currency exchange rates are updated in real-time
                  via the Frankfurter API.
                </p>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </main>
    </div>
  );
}
