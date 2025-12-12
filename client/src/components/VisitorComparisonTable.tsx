import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { useQueries } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { Shield } from "lucide-react";
import type { CityWithMetrics } from "@shared/schema";

interface VisitorComparisonTableProps {
  cities: CityWithMetrics[];
}

interface VisaType {
  name: string;
  duration: string;
  requirements?: string[];
  incomeRequired?: string;
  investmentRequired?: string;
  pathToResidency: boolean;
}

interface VisaData {
  country: string;
  welcomeScore: number;
  visaFreeCountries?: number;
  touristStayLength?: string;
  visaTypes?: {
    tourist?: VisaType;
    digitalNomad?: VisaType;
    skilledWorker?: VisaType;
    unskilledWorker?: VisaType;
    retiree?: VisaType;
    investor?: VisaType;
    entrepreneur?: VisaType;
  };
}

export default function VisitorComparisonTable({ cities }: VisitorComparisonTableProps) {
  // Fetch visa data for each city's country using useQueries (stable hook count)
  const visaQueries = useQueries({
    queries: cities.map(city => ({
      queryKey: ['/api/visa', city.country],
      queryFn: async (): Promise<VisaData | null> => {
        try {
          const res = await apiRequest('GET', `/api/visa/${encodeURIComponent(city.country)}`);
          return res.json();
        } catch {
          return null;
        }
      },
      staleTime: 1000 * 60 * 60, // 1 hour
    })),
  });

  // Estimate visitor data based on city characteristics
  const getVisitorData = (city: CityWithMetrics) => {
    const population = city.population || 1000000;
    const cultureScore = city.metrics?.cultureScore || 50;
    const economicScore = city.metrics?.economicScore || 50;
    const safetyScore = city.metrics?.safetyScore || 50;
    
    // Tourism attractiveness based on culture and safety
    const tourismFactor = (cultureScore + safetyScore) / 100;
    // Digital nomad attractiveness based on economy, culture, and housing
    const nomadFactor = (economicScore + cultureScore + (city.metrics?.housingScore || 50)) / 150;
    // Retiree attractiveness based on safety, health, and housing
    const retireeFactor = (safetyScore + (city.metrics?.healthScore || 50) + (city.metrics?.housingScore || 50)) / 150;
    
    // Estimate annual visitors (typically 1-10x population for major cities)
    const baseVisitors = population * tourismFactor * 2;
    
    return {
      annual: Math.round(baseVisitors),
      digitalNomads: Math.round(baseVisitors * 0.05 * nomadFactor),
      retirees: Math.round(baseVisitors * 0.02 * retireeFactor),
      tourists: Math.round(baseVisitors * 0.85),
      longTerm: Math.round(baseVisitors * 0.08),
    };
  };

  // Calculate estimated Welcome Score based on city metrics when no visa data exists
  const calculateEstimatedWelcomeScore = (city: CityWithMetrics): number => {
    const safetyScore = city.metrics?.safetyScore || 50;
    const economicScore = city.metrics?.economicScore || 50;
    const cultureScore = city.metrics?.cultureScore || 50;
    const governanceScore = city.metrics?.governanceScore || 50;
    const healthScore = city.metrics?.healthScore || 50;
    
    // Weight factors for welcome score estimation
    // Safety and governance are important for immigration ease
    // Culture indicates openness to foreigners
    // Economic strength correlates with visa infrastructure
    const estimatedScore = Math.round(
      (safetyScore * 0.25) +
      (governanceScore * 0.25) +
      (cultureScore * 0.20) +
      (economicScore * 0.15) +
      (healthScore * 0.15)
    );
    
    return Math.min(100, Math.max(0, estimatedScore));
  };

  const enrichedCities = cities.map((city, i) => {
    const visitorData = getVisitorData(city);
    const visaData = visaQueries[i]?.data;
    const estimatedWelcomeScore = calculateEstimatedWelcomeScore(city);
    
    return {
      ...city,
      visitorData,
      visaData,
      estimatedWelcomeScore,
      ratio: visitorData.annual / (city.population || 1000000),
    };
  });

  const highestDigitalNomads = enrichedCities.reduce((a, b) => 
    a.visitorData.digitalNomads > b.visitorData.digitalNomads ? a : b
  );

  const getWelcomeScore = (city: typeof enrichedCities[0]) => {
    return city.visaData?.welcomeScore ?? city.estimatedWelcomeScore;
  };

  const highestWelcomeScore = enrichedCities.reduce((a, b) => 
    getWelcomeScore(a) > getWelcomeScore(b) ? a : b
  );

  const formatNumber = (num: number): string => {
    if (num >= 1000000) return `${(num / 1000000).toFixed(1)}M`;
    if (num >= 1000) return `${(num / 1000).toFixed(0)}K`;
    return num.toString();
  };

  return (
    <Card data-testid="visitor-comparison-table">
      <CardHeader>
        <CardTitle className="text-lg">Visa & Entry Requirements</CardTitle>
        <p className="text-sm text-muted-foreground mt-1">
          Immigration accessibility and visa options by country
        </p>
      </CardHeader>
      <CardContent>
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>City / Country</TableHead>
                <TableHead className="text-center">Welcome Score</TableHead>
                <TableHead className="text-center">Visa Types Available</TableHead>
                <TableHead className="text-right">Est. Annual Visitors</TableHead>
                <TableHead className="text-right">Tourism Ratio</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {enrichedCities.map((city) => {
                const hasVisaData = !!city.visaData;
                const welcomeScore = getWelcomeScore(city);
                const isEstimated = !city.visaData?.welcomeScore;
                
                // Get available visa types
                const visaTypes = city.visaData?.visaTypes || {};
                const availableVisaTypes: { key: string; label: string }[] = [];
                
                if (visaTypes.retiree) availableVisaTypes.push({ key: 'retiree', label: 'Retiree' });
                if (visaTypes.investor) availableVisaTypes.push({ key: 'investor', label: 'Investor' });
                if (visaTypes.skilledWorker) availableVisaTypes.push({ key: 'skilled', label: 'Skilled Worker' });
                if (visaTypes.digitalNomad && visaTypes.digitalNomad.name !== 'No Digital Nomad Visa') {
                  availableVisaTypes.push({ key: 'nomad', label: 'Digital Nomad' });
                }
                if (visaTypes.entrepreneur) availableVisaTypes.push({ key: 'entrepreneur', label: 'Entrepreneur' });
                if (visaTypes.unskilledWorker) availableVisaTypes.push({ key: 'worker', label: 'Worker' });
                
                return (
                  <TableRow key={city.id}>
                    <TableCell className="font-medium">
                      <div className="flex flex-col">
                        <span>{city.name}</span>
                        <span className="text-xs text-muted-foreground">{city.country}</span>
                      </div>
                      {city.id === highestWelcomeScore.id && welcomeScore > 0 && (
                        <Badge variant="outline" className="mt-1 text-xs border-green-500 text-green-700 dark:text-green-300">
                          <Shield className="w-3 h-3 mr-1" />
                          Most Welcoming
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell className="text-center">
                      <div className="flex flex-col items-center">
                        <span className={`text-lg font-bold ${welcomeScore >= 70 ? 'text-green-600' : welcomeScore >= 50 ? 'text-yellow-600' : 'text-red-600'}`}>
                          {welcomeScore}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          /100{isEstimated && ' *'}
                        </span>
                      </div>
                    </TableCell>
                    <TableCell>
                      {hasVisaData && availableVisaTypes.length > 0 ? (
                        <div className="flex flex-wrap gap-1 justify-center">
                          {availableVisaTypes.slice(0, 4).map((visa) => (
                            <Badge 
                              key={visa.key} 
                              variant="secondary" 
                              className="text-xs"
                              data-testid={`visa-type-${visa.key}-${city.id}`}
                            >
                              {visa.label}
                            </Badge>
                          ))}
                          {availableVisaTypes.length > 4 && (
                            <Badge variant="outline" className="text-xs">
                              +{availableVisaTypes.length - 4} more
                            </Badge>
                          )}
                        </div>
                      ) : hasVisaData ? (
                        <span className="text-muted-foreground text-sm text-center block">Tourist only</span>
                      ) : (
                        <span className="text-muted-foreground text-sm text-center block">Unknown</span>
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      <span className={city.id === highestDigitalNomads.id ? 'font-semibold' : ''}>
                        {formatNumber(city.visitorData.annual)}
                      </span>
                    </TableCell>
                    <TableCell className="text-right">
                      <Badge variant="secondary">
                        {city.ratio.toFixed(1)}:1
                      </Badge>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>

        <div className="mt-4 p-3 bg-muted/50 rounded-lg space-y-2">
          <p className="text-xs text-muted-foreground">
            <strong>Welcome Score:</strong> 0-100 rating based on tourist access, visa options, and immigration pathways. Scores marked with * are <em>estimated</em> from city metrics.
          </p>
          <p className="text-xs text-muted-foreground">
            <strong>Visa Types:</strong> Retiree, Investor, Skilled Worker, Digital Nomad, Entrepreneur - researched for select countries only.
          </p>
          <p className="text-xs text-muted-foreground">
            <strong>Annual Visitors & Tourism Ratio:</strong> <em>Modeled estimates</em> - calculated from population, culture, and safety scores. Not real tourism statistics.
          </p>
        </div>
      </CardContent>
    </Card>
  );
}
