import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Skeleton } from "@/components/ui/skeleton";
import CitySearch from "@/components/CitySearch";
import GlobeVisualization from "@/components/GlobeVisualization";
import FeedbackButton from "@/components/FeedbackButton";
import { useSelectedCities } from "@/context/SelectedCitiesContext";
import type { CityWithMetrics } from "@shared/schema";
import { Globe, AlertCircle } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";

// Transform API city data to CityWithMetrics format
interface ApiCityData {
  id: string;
  name: string;
  country: string;
  population: number;
  populationGrowthPct?: number;
  populationTier?: string;
  latitude: number;
  longitude: number;
  region?: string;
  dataSource?: {
    source: string;
    reliability: string;
    lastUpdated: string;
    notes?: string;
  };
  metricsDataSource?: {
    source: string;
    reliability: string;
    lastUpdated: string;
    notes?: string;
  };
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
    populationGrowthPct: city.populationGrowthPct,
    populationTier: city.populationTier as any,
    latitude: city.latitude,
    longitude: city.longitude,
    lastUpdated: new Date(),
    dataSource: city.dataSource as any,
    metricsDataSource: city.metricsDataSource as any,
    metrics: {
      id: city.id,
      cityId: city.id,
      ...city.metrics,
      lastUpdated: new Date(),
    },
  };
}

export default function Home() {
  const [searchQuery, setSearchQuery] = useState("");
  const { selectedCities, toggleCity, maxSelections } = useSelectedCities();

  // Fetch all cities for the globe (larger limit)
  const { data: allCitiesData, isLoading: isLoadingAll } = useQuery<{ cities: ApiCityData[]; total: number; totalAvailable: number }>({
    queryKey: ['/api/cities/search', 'all'],
    queryFn: async () => {
      const params = new URLSearchParams();
      params.set('limit', '500'); // Get all cities for globe
      const res = await fetch(`/api/cities/search?${params.toString()}`);
      if (!res.ok) throw new Error('Failed to fetch cities');
      return res.json();
    },
    staleTime: 60000, // Cache for 1 minute
  });

  // Fetch filtered cities when searching
  const { data: searchData, isLoading: isSearching } = useQuery<{ cities: ApiCityData[]; total: number; totalAvailable: number }>({
    queryKey: ['/api/cities/search', searchQuery],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (searchQuery.trim()) {
        params.set('q', searchQuery.trim());
      }
      params.set('limit', '500');
      const res = await fetch(`/api/cities/search?${params.toString()}`);
      if (!res.ok) throw new Error('Failed to search cities');
      return res.json();
    },
    enabled: !!searchQuery.trim(),
    staleTime: 30000,
  });

  // Use search results if searching, otherwise show all
  const displayData = searchQuery.trim() ? searchData : allCitiesData;
  const cities = displayData?.cities?.map(transformToCityWithMetrics) ?? [];
  const totalAvailable = allCitiesData?.totalAvailable ?? 0;
  const isLoading = isLoadingAll || (searchQuery.trim() && isSearching);

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b sticky top-0 bg-background/95 backdrop-blur z-10">
        <div className="container mx-auto px-4 py-4">
          <div className="flex flex-wrap justify-between items-center gap-2">
            <h1 className="text-2xl font-bold text-foreground flex items-center gap-2">
              <Globe className="w-6 h-6 text-primary" />
              NomadCompare
            </h1>
            <FeedbackButton />
          </div>
        </div>
      </header>

      <main className="container mx-auto px-4 py-6">
        <div className="mb-6 text-center">
          <h2 className="text-3xl font-bold mb-3">Explore Quality of Life Worldwide</h2>
          <p className="text-lg text-muted-foreground mb-4">
            Click cities on the globe to compare up to 6 destinations
          </p>
          <div className="max-w-md mx-auto">
            <CitySearch onSearch={setSearchQuery} placeholder="Search cities to highlight..." />
          </div>
          {searchQuery.trim() && cities.length > 0 && (
            <p className="text-sm text-muted-foreground mt-2">
              Showing {cities.length} cities matching "{searchQuery}"
            </p>
          )}
        </div>

        {isLoading ? (
          <div className="flex flex-col items-center justify-center py-20">
            <div className="w-64 h-64 rounded-full bg-muted animate-pulse mb-4" />
            <Skeleton className="h-6 w-48 mb-2" />
            <Skeleton className="h-4 w-32" />
          </div>
        ) : cities.length === 0 && searchQuery.trim() ? (
          <Alert className="max-w-md mx-auto">
            <AlertCircle className="h-4 w-4" />
            <AlertDescription>
              No cities found matching "{searchQuery}". Try a different search term.
            </AlertDescription>
          </Alert>
        ) : (
          <GlobeVisualization
            cities={cities}
            selectedCities={selectedCities}
            onToggleSelect={toggleCity}
            maxSelections={maxSelections}
            searchQuery={searchQuery}
          />
        )}

        <div className="mt-8 text-center text-sm text-muted-foreground">
          <p className="flex items-center justify-center gap-1">
            <Globe className="w-4 h-4" />
            {totalAvailable} cities available worldwide including major metros, tourism hotspots, and digital nomad destinations
          </p>
        </div>
      </main>
    </div>
  );
}
