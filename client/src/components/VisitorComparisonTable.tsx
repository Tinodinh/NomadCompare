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
import { TrendingUp, Award } from "lucide-react";
import type { CityWithMetrics } from "@shared/schema";

interface VisitorComparisonTableProps {
  cities: CityWithMetrics[];
}

export default function VisitorComparisonTable({ cities }: VisitorComparisonTableProps) {
  //todo: remove mock functionality - get real visitor data from API
  const getVisitorData = (cityId: string) => {
    const mockData: Record<string, any> = {
      '1': { 
        annual: 25800000, 
        digitalNomads: 4200000,
        retirees: 800000,
        tourists: 18000000,
        longTerm: 2800000,
      },
      '2': { 
        annual: 31900000, 
        digitalNomads: 2100000,
        retirees: 500000,
        tourists: 27000000,
        longTerm: 2300000,
      },
      '4': { 
        annual: 19100000, 
        digitalNomads: 5500000,
        retirees: 1200000,
        tourists: 10000000,
        longTerm: 2400000,
      },
    };
    return mockData[cityId] || { 
      annual: 15000000, 
      digitalNomads: 2000000,
      retirees: 1000000,
      tourists: 10000000,
      longTerm: 2000000,
    };
  };

  const getVisitorRatio = (cityId: string, population: number): number => {
    const data = getVisitorData(cityId);
    return data.annual / population;
  };

  const getTopCategory = (cityId: string): string => {
    const data = getVisitorData(cityId);
    const categories = {
      'Digital Nomads': data.digitalNomads,
      'Retirees': data.retirees,
      'Tourists': data.tourists,
      'Long-term': data.longTerm,
    };
    const top = Object.entries(categories).reduce((a, b) => a[1] > b[1] ? a : b);
    return top[0];
  };

  const enrichedCities = cities.map(city => ({
    ...city,
    visitorData: getVisitorData(city.id),
    ratio: getVisitorRatio(city.id, city.population || 1000000),
    topCategory: getTopCategory(city.id),
  }));

  const highestDigitalNomads = enrichedCities.reduce((a, b) => 
    a.visitorData.digitalNomads > b.visitorData.digitalNomads ? a : b
  );

  const highestRetirees = enrichedCities.reduce((a, b) => 
    a.visitorData.retirees > b.visitorData.retirees ? a : b
  );

  return (
    <Card data-testid="visitor-comparison-table">
      <CardHeader>
        <CardTitle className="text-lg">Visitor & Migration Trends</CardTitle>
        <p className="text-sm text-muted-foreground mt-1">
          Annual visitor statistics and migration patterns
        </p>
      </CardHeader>
      <CardContent>
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>City</TableHead>
                <TableHead className="text-right">Total Visitors</TableHead>
                <TableHead className="text-right">Digital Nomads</TableHead>
                <TableHead className="text-right">Retirees</TableHead>
                <TableHead className="text-right">Visitor Ratio</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {enrichedCities.map((city) => (
                <TableRow key={city.id}>
                  <TableCell className="font-medium">
                    <div>
                      {city.name}
                      {city.id === highestDigitalNomads.id && (
                        <Badge variant="outline" className="ml-2 text-xs border-purple-500 text-purple-700 dark:text-purple-300">
                          <TrendingUp className="w-3 h-3 mr-1" />
                          Digital Nomad Hub
                        </Badge>
                      )}
                      {city.id === highestRetirees.id && (
                        <Badge variant="outline" className="ml-2 text-xs border-orange-500 text-orange-700 dark:text-orange-300">
                          <Award className="w-3 h-3 mr-1" />
                          Retirement Hot Spot
                        </Badge>
                      )}
                    </div>
                  </TableCell>
                  <TableCell className="text-right">
                    {(city.visitorData.annual / 1000000).toFixed(1)}M
                  </TableCell>
                  <TableCell className="text-right">
                    <span className={city.id === highestDigitalNomads.id ? 'font-semibold text-purple-600 dark:text-purple-400' : ''}>
                      {(city.visitorData.digitalNomads / 1000000).toFixed(1)}M
                    </span>
                  </TableCell>
                  <TableCell className="text-right">
                    <span className={city.id === highestRetirees.id ? 'font-semibold text-orange-600 dark:text-orange-400' : ''}>
                      {(city.visitorData.retirees / 1000000).toFixed(1)}M
                    </span>
                  </TableCell>
                  <TableCell className="text-right">
                    <Badge variant="secondary">
                      {city.ratio.toFixed(1)}:1
                    </Badge>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>

        <div className="mt-4 p-3 bg-muted/50 rounded-lg">
          <p className="text-xs text-muted-foreground">
            <strong>Visitor Ratio:</strong> Number of annual visitors per resident. 
            Higher ratios indicate tourism-heavy cities.
          </p>
        </div>
      </CardContent>
    </Card>
  );
}
