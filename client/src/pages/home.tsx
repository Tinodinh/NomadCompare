import { useState, useMemo } from "react";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import CitySearch from "@/components/CitySearch";
import CityCard from "@/components/CityCard";
import type { CityWithMetrics } from "@shared/schema";
import { ArrowRight } from "lucide-react";

export default function Home() {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCities, setSelectedCities] = useState<CityWithMetrics[]>([]);

  //todo: remove mock functionality
  const mockCities: CityWithMetrics[] = [
    {
      id: '1',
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
    },
    {
      id: '2',
      name: 'Tokyo',
      country: 'Japan',
      population: 13960000,
      latitude: 35.6762,
      longitude: 139.6503,
      lastUpdated: new Date(),
      metrics: {
        id: '2',
        cityId: '2',
        economicScore: 88,
        housingScore: 52,
        healthScore: 92,
        safetyScore: 95,
        educationScore: 90,
        transportationScore: 96,
        environmentScore: 65,
        cultureScore: 85,
        governanceScore: 82,
        infrastructureScore: 94,
        overallScore: 83.9,
        lastUpdated: new Date(),
      },
    },
    {
      id: '3',
      name: 'Berlin',
      country: 'Germany',
      population: 3645000,
      latitude: 52.5200,
      longitude: 13.4050,
      lastUpdated: new Date(),
      metrics: {
        id: '3',
        cityId: '3',
        economicScore: 72,
        housingScore: 68,
        healthScore: 88,
        safetyScore: 78,
        educationScore: 85,
        transportationScore: 82,
        environmentScore: 75,
        cultureScore: 88,
        governanceScore: 90,
        infrastructureScore: 85,
        overallScore: 81.1,
        lastUpdated: new Date(),
      },
    },
    {
      id: '4',
      name: 'Singapore',
      country: 'Singapore',
      population: 5686000,
      latitude: 1.3521,
      longitude: 103.8198,
      lastUpdated: new Date(),
      metrics: {
        id: '4',
        cityId: '4',
        economicScore: 95,
        housingScore: 58,
        healthScore: 90,
        safetyScore: 98,
        educationScore: 92,
        transportationScore: 94,
        environmentScore: 70,
        cultureScore: 78,
        governanceScore: 95,
        infrastructureScore: 96,
        overallScore: 86.6,
        lastUpdated: new Date(),
      },
    },
    {
      id: '5',
      name: 'Melbourne',
      country: 'Australia',
      population: 5078000,
      latitude: -37.8136,
      longitude: 144.9631,
      lastUpdated: new Date(),
      metrics: {
        id: '5',
        cityId: '5',
        economicScore: 78,
        housingScore: 62,
        healthScore: 85,
        safetyScore: 82,
        educationScore: 88,
        transportationScore: 75,
        environmentScore: 78,
        cultureScore: 82,
        governanceScore: 85,
        infrastructureScore: 80,
        overallScore: 79.5,
        lastUpdated: new Date(),
      },
    },
    {
      id: '6',
      name: 'Vancouver',
      country: 'Canada',
      population: 2581000,
      latitude: 49.2827,
      longitude: -123.1207,
      lastUpdated: new Date(),
      metrics: {
        id: '6',
        cityId: '6',
        economicScore: 75,
        housingScore: 42,
        healthScore: 90,
        safetyScore: 88,
        educationScore: 85,
        transportationScore: 70,
        environmentScore: 85,
        cultureScore: 80,
        governanceScore: 88,
        infrastructureScore: 78,
        overallScore: 78.1,
        lastUpdated: new Date(),
      },
    },
  ];

  const filteredCities = useMemo(() => {
    if (!searchQuery.trim()) return mockCities;
    const query = searchQuery.toLowerCase();
    return mockCities.filter(city =>
      city.name.toLowerCase().includes(query) ||
      city.country.toLowerCase().includes(query)
    );
  }, [searchQuery]);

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
          <div className="flex justify-between items-center">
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
          <p className="text-lg text-muted-foreground mb-6">
            Select up to 5 cities to compare economic, safety, health, and lifestyle metrics
          </p>
          <CitySearch onSearch={setSearchQuery} />
        </div>

        {selectedCities.length > 0 && (
          <div className="mb-6 p-4 bg-primary/5 border border-primary/20 rounded-lg">
            <div className="flex items-center justify-between">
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

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredCities.map(city => (
            <CityCard
              key={city.id}
              city={city}
              isSelected={selectedCities.some(c => c.id === city.id)}
              onToggleSelect={handleToggleCity}
            />
          ))}
        </div>

        {filteredCities.length === 0 && (
          <div className="text-center py-12">
            <p className="text-muted-foreground">No cities found matching your search.</p>
          </div>
        )}
      </main>
    </div>
  );
}
