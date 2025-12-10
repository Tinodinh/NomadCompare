import { useState } from "react";
import { Link } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import CitySearch from "@/components/CitySearch";
import CityCard from "@/components/CityCard";
import type { CityWithMetrics } from "@shared/schema";
import { ArrowRight, Globe } from "lucide-react";

// Transform API city data to CityWithMetrics format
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

export default function Home() {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCities, setSelectedCities] = useState<CityWithMetrics[]>([]);

  // Fetch cities from API based on search query
  const { data: searchData, isLoading } = useQuery<{ cities: ApiCityData[]; total: number; totalAvailable: number }>({
    queryKey: ['/api/cities/search', searchQuery],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (searchQuery.trim()) {
        params.set('q', searchQuery.trim());
      }
      params.set('limit', '30');
      const res = await fetch(`/api/cities/search?${params.toString()}`);
      if (!res.ok) throw new Error('Failed to search cities');
      return res.json();
    },
    staleTime: 30000, // Cache for 30 seconds
  });

  const cities = searchData?.cities?.map(transformToCityWithMetrics) ?? [];
  const totalAvailable = searchData?.totalAvailable ?? 0;

  const handleToggleCity = (city: CityWithMetrics) => {
    setSelectedCities(prev => {
      const isSelected = prev.some(c => c.id === city.id);
      if (isSelected) {
        return prev.filter(c => c.id !== city.id);
      }
      if (prev.length >= 5) {
        alert('You can compare up to 5 cities');
        return prev;
      }
      return [...prev, city];
    });
  };

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b sticky top-0 bg-background/95 backdrop-blur z-10">
        <div className="container mx-auto px-4 py-4">
          <div className="flex flex-wrap justify-between items-center gap-2">
            <h1 className="text-2xl font-bold text-foreground">City Life Comparison</h1>
            {selectedCities.length > 0 && (
              <Link href="/compare">
                <Button data-testid="button-compare-cities">
                  Compare {selectedCities.length} {selectedCities.length === 1 ? 'City' : 'Cities'}
                  <ArrowRight className="w-4 h-4 ml-2" />
                </Button>
              </Link>
            )}
          </div>
        </div>
      </header>

      <main className="container mx-auto px-4 py-8">
        <div className="mb-8 text-center">
          <h2 className="text-3xl font-bold mb-3">Compare Quality of Life Across Cities</h2>
          <p className="text-lg text-muted-foreground mb-2">
            Select up to 5 cities to compare economic, safety, health, and lifestyle metrics
          </p>
          <p className="text-sm text-muted-foreground mb-6 flex items-center justify-center gap-1">
            <Globe className="w-4 h-4" />
            {totalAvailable} cities available worldwide
          </p>
          <CitySearch onSearch={setSearchQuery} />
        </div>

        {selectedCities.length > 0 && (
          <div className="mb-6 p-4 bg-primary/5 border border-primary/20 rounded-lg">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-medium">
                Selected: {selectedCities.map(c => c.name).join(', ')}
              </p>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setSelectedCities([])}
                data-testid="button-clear-selection"
              >
                Clear All
              </Button>
            </div>
          </div>
        )}

        {isLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3, 4, 5, 6].map(i => (
              <div key={i} className="border rounded-lg p-4">
                <Skeleton className="h-6 w-3/4 mb-2" />
                <Skeleton className="h-4 w-1/2 mb-4" />
                <Skeleton className="h-20 w-full mb-4" />
                <Skeleton className="h-8 w-full" />
              </div>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {cities.map(city => (
              <CityCard
                key={city.id}
                city={city}
                isSelected={selectedCities.some(c => c.id === city.id)}
                onToggleSelect={handleToggleCity}
              />
            ))}
          </div>
        )}

        {!isLoading && cities.length === 0 && (
          <div className="text-center py-12">
            <p className="text-muted-foreground">No cities found matching your search.</p>
          </div>
        )}

        {!isLoading && searchQuery && cities.length > 0 && (
          <div className="text-center mt-6 text-sm text-muted-foreground">
            Showing {cities.length} result{cities.length !== 1 ? 's' : ''} for "{searchQuery}"
          </div>
        )}
      </main>
    </div>
  );
}
