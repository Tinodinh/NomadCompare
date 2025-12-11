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
import { Plane, Shield } from "lucide-react";
import type { CityWithMetrics } from "@shared/schema";

interface VisitorComparisonTableProps {
  cities: CityWithMetrics[];
}

interface VisaData {
  country: string;
  welcomeScore: number;
  visaFreeCountries: number;
  touristVisa?: {
    duration: string;
    cost: string;
    processingTime: string;
  };
  digitalNomadVisa?: {
    available: boolean;
    duration?: string;
    minIncome?: string;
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

  const enrichedCities = cities.map((city, i) => {
    const visitorData = getVisitorData(city);
    const visaData = visaQueries[i]?.data;
    return {
      ...city,
      visitorData,
      visaData,
      ratio: visitorData.annual / (city.population || 1000000),
    };
  });

  const highestDigitalNomads = enrichedCities.reduce((a, b) => 
    a.visitorData.digitalNomads > b.visitorData.digitalNomads ? a : b
  );

  const highestWelcomeScore = enrichedCities.reduce((a, b) => 
    (a.visaData?.welcomeScore || 0) > (b.visaData?.welcomeScore || 0) ? a : b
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
                <TableHead className="text-center">Digital Nomad Visa</TableHead>
                <TableHead className="text-right">Est. Annual Visitors</TableHead>
                <TableHead className="text-right">Tourism Ratio</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {enrichedCities.map((city) => {
                const hasVisaData = !!city.visaData;
                const welcomeScore = city.visaData?.welcomeScore || 0;
                const hasNomadVisa = city.visaData?.digitalNomadVisa?.available;
                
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
                      {hasVisaData ? (
                        <div className="flex flex-col items-center">
                          <span className={`text-lg font-bold ${welcomeScore >= 70 ? 'text-green-600' : welcomeScore >= 50 ? 'text-yellow-600' : 'text-red-600'}`}>
                            {welcomeScore}
                          </span>
                          <span className="text-xs text-muted-foreground">/100</span>
                        </div>
                      ) : (
                        <span className="text-muted-foreground text-sm">N/A</span>
                      )}
                    </TableCell>
                    <TableCell className="text-center">
                      {hasNomadVisa ? (
                        <Badge className="bg-purple-100 text-purple-700 dark:bg-purple-900 dark:text-purple-300">
                          <Plane className="w-3 h-3 mr-1" />
                          Available
                        </Badge>
                      ) : hasVisaData ? (
                        <span className="text-muted-foreground text-sm">Not Available</span>
                      ) : (
                        <span className="text-muted-foreground text-sm">Unknown</span>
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
            <strong>Welcome Score:</strong> 0-100 rating based on tourist access, digital nomad options, and immigration pathways.
          </p>
          <p className="text-xs text-muted-foreground">
            <strong>Tourism Ratio:</strong> Estimated annual visitors per resident. Higher ratios indicate tourism-focused destinations.
          </p>
          <Badge variant="outline" className="text-xs mt-2">
            Visa data for select countries only
          </Badge>
        </div>
      </CardContent>
    </Card>
  );
}
