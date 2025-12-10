import { Link, useRoute } from "wouter";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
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
import { ArrowLeft, MapPin, Users } from "lucide-react";
import { CATEGORY_LABELS } from "@shared/schema";
import type { CityWithMetrics, DetailedMetric } from "@shared/schema";

export default function CityDetail() {
  const [, params] = useRoute("/city/:id");

  //todo: remove mock functionality - fetch city data from API
  const mockCity: CityWithMetrics = {
    id: params?.id || '1',
    name: 'San Francisco',
    country: 'United States',
    population: 873965,
    latitude: 37.7749,
    longitude: -122.4194,
    lastUpdated: new Date(),
    metrics: {
      id: '1',
      cityId: '1',
      economicScore: 85,
      housingScore: 45,
      healthScore: 78,
      safetyScore: 62,
      educationScore: 88,
      transportationScore: 72,
      environmentScore: 68,
      cultureScore: 92,
      governanceScore: 75,
      infrastructureScore: 80,
      overallScore: 74.5,
      lastUpdated: new Date(),
    },
  };

  //todo: remove mock functionality - fetch real detailed metrics from API
  const mockDetailedMetrics: DetailedMetric[] = [
    {
      id: '1',
      cityId: '1',
      metricName: 'Median Household Income',
      metricValue: 112449,
      metricUnit: 'USD',
      category: 'economic',
      source: 'US Census Bureau',
      lastUpdated: new Date(),
    },
    {
      id: '2',
      cityId: '1',
      metricName: 'Unemployment Rate',
      metricValue: 3.8,
      metricUnit: '%',
      category: 'economic',
      source: 'BLS',
      lastUpdated: new Date(),
    },
    {
      id: '3',
      cityId: '1',
      metricName: 'GDP Growth Rate',
      metricValue: 4.2,
      metricUnit: '%',
      category: 'economic',
      source: 'BEA',
      lastUpdated: new Date(),
    },
    {
      id: '4',
      cityId: '1',
      metricName: 'Violent Crime Rate',
      metricValue: 715,
      metricUnit: 'per 100k',
      category: 'safety',
      source: 'FBI UCR',
      lastUpdated: new Date(),
    },
    {
      id: '5',
      cityId: '1',
      metricName: 'Property Crime Rate',
      metricValue: 4250,
      metricUnit: 'per 100k',
      category: 'safety',
      source: 'FBI UCR',
      lastUpdated: new Date(),
    },
    {
      id: '6',
      cityId: '1',
      metricName: 'Police Officers',
      metricValue: 285,
      metricUnit: 'per 100k',
      category: 'safety',
      source: 'SFPD',
      lastUpdated: new Date(),
    },
    {
      id: '7',
      cityId: '1',
      metricName: 'Air Quality Index',
      metricValue: 48,
      metricUnit: 'AQI',
      category: 'environment',
      source: 'EPA',
      lastUpdated: new Date(),
    },
    {
      id: '8',
      cityId: '1',
      metricName: 'Green Space Coverage',
      metricValue: 21.3,
      metricUnit: '%',
      category: 'environment',
      source: 'City Planning',
      lastUpdated: new Date(),
    },
    {
      id: '9',
      cityId: '1',
      metricName: 'Median Rent',
      metricValue: 3200,
      metricUnit: 'USD/month',
      category: 'housing',
      source: 'Zillow',
      lastUpdated: new Date(),
    },
    {
      id: '10',
      cityId: '1',
      metricName: 'Home Ownership Rate',
      metricValue: 38.5,
      metricUnit: '%',
      category: 'housing',
      source: 'US Census Bureau',
      lastUpdated: new Date(),
    },
    {
      id: '11',
      cityId: '1',
      metricName: 'Average Commute Time',
      metricValue: 33,
      metricUnit: 'minutes',
      category: 'transportation',
      source: 'US Census Bureau',
      lastUpdated: new Date(),
    },
    {
      id: '12',
      cityId: '1',
      metricName: 'Public Transit Coverage',
      metricValue: 68,
      metricUnit: '%',
      category: 'transportation',
      source: 'SFMTA',
      lastUpdated: new Date(),
    },
    {
      id: '13',
      cityId: '1',
      metricName: 'Hospitals',
      metricValue: 320,
      metricUnit: 'per 100k',
      category: 'health',
      source: 'CDC',
      lastUpdated: new Date(),
    },
    {
      id: '14',
      cityId: '1',
      metricName: 'Life Expectancy',
      metricValue: 83.2,
      metricUnit: 'years',
      category: 'health',
      source: 'County Health Dept',
      lastUpdated: new Date(),
    },
    {
      id: '15',
      cityId: '1',
      metricName: 'High School Graduation Rate',
      metricValue: 89.5,
      metricUnit: '%',
      category: 'education',
      source: 'State Dept of Education',
      lastUpdated: new Date(),
    },
    {
      id: '16',
      cityId: '1',
      metricName: 'Student-Teacher Ratio',
      metricValue: 16.2,
      metricUnit: 'students/teacher',
      category: 'education',
      source: 'SFUSD',
      lastUpdated: new Date(),
    },
  ];

  const getMetricsForCategory = (category: string): DetailedMetric[] => {
    return mockDetailedMetrics.filter(m => m.category === category);
  };

  //todo: remove mock functionality - fetch real population growth data
  const mockPopulationData = [
    { year: 2019, population: 850000 },
    { year: 2020, population: 855000 },
    { year: 2021, population: 862000 },
    { year: 2022, population: 868000 },
    { year: 2023, population: 873965 },
  ];

  //todo: remove mock functionality - fetch real visitor data
  const mockVisitorBreakdown = {
    tourists: 18000000,
    digitalNomads: 4200000,
    retirees: 800000,
    longTermVisitors: 2800000,
    other: 0,
  };

  //todo: remove mock functionality - fetch real migration data from official APIs
  const mockMigrationData = [
    { year: 2019, immigration: 45000, emigration: 38000, netMigration: 7000 },
    { year: 2020, immigration: 42000, emigration: 35000, netMigration: 7000 },
    { year: 2021, immigration: 48000, emigration: 32000, netMigration: 16000 },
    { year: 2022, immigration: 52000, emigration: 30000, netMigration: 22000 },
    { year: 2023, immigration: 55000, emigration: 28000, netMigration: 27000 },
  ];

  const categories = [
    { key: 'economic', value: mockCity.metrics?.economicScore ?? 0 },
    { key: 'housing', value: mockCity.metrics?.housingScore ?? 0 },
    { key: 'health', value: mockCity.metrics?.healthScore ?? 0 },
    { key: 'safety', value: mockCity.metrics?.safetyScore ?? 0 },
    { key: 'education', value: mockCity.metrics?.educationScore ?? 0 },
    { key: 'transportation', value: mockCity.metrics?.transportationScore ?? 0 },
    { key: 'environment', value: mockCity.metrics?.environmentScore ?? 0 },
    { key: 'culture', value: mockCity.metrics?.cultureScore ?? 0 },
    { key: 'governance', value: mockCity.metrics?.governanceScore ?? 0 },
    { key: 'infrastructure', value: mockCity.metrics?.infrastructureScore ?? 0 },
  ];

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
            <div className="flex justify-between items-start">
              <div>
                <CardTitle className="text-3xl font-bold mb-2">{mockCity.name}</CardTitle>
                <div className="flex items-center gap-4 text-muted-foreground">
                  <div className="flex items-center gap-1">
                    <MapPin className="w-4 h-4" />
                    <span>{mockCity.country}</span>
                  </div>
                  {mockCity.population && (
                    <div className="flex items-center gap-1">
                      <Users className="w-4 h-4" />
                      <span>{mockCity.population.toLocaleString()}</span>
                    </div>
                  )}
                </div>
              </div>
              <ScoreBadge score={mockCity.metrics?.overallScore ?? 0} size="lg" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="flex justify-center">
              <RadarChart metrics={mockCity.metrics} cityName={mockCity.name} size="lg" />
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
                <PopulationGrowthChart cityName={mockCity.name} data={mockPopulationData} />
                <MigrationStatistics 
                  cityName={mockCity.name}
                  country={mockCity.country}
                  data={mockMigrationData}
                />
                <VisitorStatistics 
                  cityName={mockCity.name}
                  annualVisitors={25800000}
                  residentPopulation={mockCity.population || 873965}
                  breakdown={mockVisitorBreakdown}
                />
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <CostOfLivingBreakdown cityName={mockCity.name} country={mockCity.country} baseCurrency="USD" />
                <ConvenienceOfEntry cityName={mockCity.name} country={mockCity.country} />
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
            <MetricsTable metrics={mockDetailedMetrics} />
          </TabsContent>

          <TabsContent value="about" className="mt-6">
            <Card>
              <CardHeader>
                <CardTitle>About {mockCity.name}</CardTitle>
              </CardHeader>
              <CardContent className="prose dark:prose-invert max-w-none">
                <p className="text-muted-foreground">
                  Quality of life data for this city is aggregated from multiple sources including
                  government databases, international organizations, and local statistics bureaus.
                  All metrics are normalized to a 0-100 scale for easy comparison.
                </p>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </main>
    </div>
  );
}
