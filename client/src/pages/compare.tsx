import { useState, useMemo } from "react";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import ComparisonCard from "@/components/ComparisonCard";
import WeightPanel from "@/components/WeightPanel";
import RadarChart from "@/components/RadarChart";
import CostComparisonTable from "@/components/CostComparisonTable";
import VisitorComparisonTable from "@/components/VisitorComparisonTable";
import MigrationComparisonTable from "@/components/MigrationComparisonTable";
import { ArrowLeft, LayoutGrid } from "lucide-react";
import { DEFAULT_WEIGHTS, CATEGORY_LABELS } from "@shared/schema";
import type { CityWithMetrics } from "@shared/schema";

export default function Compare() {
  //todo: remove mock functionality - get selected cities from state/URL params
  const mockSelectedCities: CityWithMetrics[] = [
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
  ];

  const [selectedCities] = useState<CityWithMetrics[]>(mockSelectedCities);
  const [weights, setWeights] = useState<Record<string, number>>(DEFAULT_WEIGHTS);
  const [customScores, setCustomScores] = useState<Record<string, number>>({});
  const [showRadarView, setShowRadarView] = useState(false);

  const calculateCustomScore = (city: CityWithMetrics) => {
    if (!city.metrics) return 0;

    const categoryScores: Record<string, number> = {
      economic: city.metrics.economicScore ?? 0,
      housing: city.metrics.housingScore ?? 0,
      health: city.metrics.healthScore ?? 0,
      safety: city.metrics.safetyScore ?? 0,
      education: city.metrics.educationScore ?? 0,
      transportation: city.metrics.transportationScore ?? 0,
      environment: city.metrics.environmentScore ?? 0,
      culture: city.metrics.cultureScore ?? 0,
      governance: city.metrics.governanceScore ?? 0,
      infrastructure: city.metrics.infrastructureScore ?? 0,
    };

    let score = 0;
    Object.entries(categoryScores).forEach(([key, value]) => {
      score += value * (weights[key] || 0);
    });

    return score;
  };

  const handleApplyWeights = () => {
    const newScores: Record<string, number> = {};
    selectedCities.forEach(city => {
      newScores[city.id] = calculateCustomScore(city);
    });
    setCustomScores(newScores);
    console.log('Applied custom weights:', newScores);
  };

  const handleRemoveCity = (cityId: string) => {
    console.log('Remove city:', cityId);
  };

  const sortedCities = useMemo(() => {
    return [...selectedCities].sort((a, b) => {
      const scoreA = customScores[a.id] ?? a.metrics?.overallScore ?? 0;
      const scoreB = customScores[b.id] ?? b.metrics?.overallScore ?? 0;
      return scoreB - scoreA;
    });
  }, [selectedCities, customScores]);

  if (selectedCities.length === 0) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-center">
          <h2 className="text-2xl font-bold mb-4">No Cities Selected</h2>
          <p className="text-muted-foreground mb-6">Please select cities from the home page to compare</p>
          <Link href="/">
            <Button>
              <ArrowLeft className="w-4 h-4 mr-2" />
              Back to Home
            </Button>
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b sticky top-0 bg-background/95 backdrop-blur z-10">
        <div className="container mx-auto px-4 py-4">
          <div className="flex justify-between items-center">
            <div className="flex items-center gap-3">
              <Link href="/">
                <Button variant="ghost" size="icon" data-testid="button-back-home">
                  <ArrowLeft className="w-4 h-4" />
                </Button>
              </Link>
              <h1 className="text-2xl font-bold">City Comparison</h1>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setShowRadarView(!showRadarView)}
              data-testid="button-toggle-view"
            >
              <LayoutGrid className="w-4 h-4 mr-2" />
              {showRadarView ? 'Card View' : 'Radar View'}
            </Button>
          </div>
        </div>
      </header>

      <main className="container mx-auto px-4 py-8">
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
          <div className="lg:col-span-1">
            <div className="sticky top-24">
              <WeightPanel
                weights={weights}
                onChange={setWeights}
                onApply={handleApplyWeights}
              />
            </div>
          </div>

          <div className="lg:col-span-3 space-y-6">
            <MigrationComparisonTable cities={sortedCities} />
            <VisitorComparisonTable cities={sortedCities} />
            <CostComparisonTable cities={sortedCities} />
            
            {showRadarView ? (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-8">
                {sortedCities.map((city) => (
                  <div key={city.id} className="flex flex-col items-center space-y-4">
                    <div className="text-center">
                      <h3 className="text-xl font-bold">{city.name}</h3>
                      <p className="text-sm text-muted-foreground">{city.country}</p>
                    </div>
                    <RadarChart
                      metrics={city.metrics}
                      cityName={city.name}
                      size="md"
                    />
                  </div>
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
                {sortedCities.map((city) => (
                  <ComparisonCard
                    key={city.id}
                    city={city}
                    customScore={customScores[city.id]}
                    onRemove={() => handleRemoveCity(city.id)}
                  />
                ))}
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
