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
import { TrendingUp, TrendingDown, Minus, Users } from "lucide-react";
import type { CityWithMetrics } from "@shared/schema";

interface MigrationComparisonTableProps {
  cities: CityWithMetrics[];
}

export default function MigrationComparisonTable({ cities }: MigrationComparisonTableProps) {
  // Calculate migration estimates based on population growth rate and population
  const getMigrationData = (city: CityWithMetrics) => {
    const population = city.population || 1000000;
    const growthPct = city.populationGrowthPct ?? 0.5;
    
    // Net migration is approximately 60-80% of population growth in urban areas
    // The rest is natural increase (births - deaths)
    const migrationContribution = 0.7; // 70% of growth is from migration
    const annualGrowth = population * (growthPct / 100);
    const netMigration = Math.round(annualGrowth * migrationContribution);
    
    // Estimate immigration and emigration based on city characteristics
    // Higher economic scores tend to attract more immigrants
    const economicScore = city.metrics?.economicScore || 50;
    const attractiveness = economicScore / 100;
    
    // Immigration is typically higher than emigration for growing cities
    const baseFlow = Math.abs(netMigration) * 1.5;
    const immigration = netMigration > 0 
      ? Math.round(baseFlow * (0.5 + attractiveness * 0.5))
      : Math.round(baseFlow * 0.4);
    const emigration = immigration - netMigration;
    
    return { 
      immigration: Math.max(0, immigration), 
      emigration: Math.max(0, emigration), 
      netMigration,
      growthPct 
    };
  };

  const enrichedCities = cities.map(city => ({
    ...city,
    migrationData: getMigrationData(city),
  }));

  const highestNet = enrichedCities.reduce((a, b) => 
    a.migrationData.netMigration > b.migrationData.netMigration ? a : b
  );

  const lowestNet = enrichedCities.reduce((a, b) => 
    a.migrationData.netMigration < b.migrationData.netMigration ? a : b
  );

  return (
    <Card data-testid="migration-comparison-table">
      <CardHeader>
        <CardTitle className="text-lg">Population & Migration Trends</CardTitle>
        <p className="text-sm text-muted-foreground mt-1">
          Population size, growth rates, and estimated annual migration flows
        </p>
      </CardHeader>
      <CardContent>
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>City</TableHead>
                <TableHead className="text-right">Population</TableHead>
                <TableHead className="text-right">Growth Rate</TableHead>
                <TableHead className="text-right">Est. Immigration</TableHead>
                <TableHead className="text-right">Est. Emigration</TableHead>
                <TableHead className="text-right">Net Migration</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {enrichedCities.map((city) => {
                const isPositive = city.migrationData.netMigration > 0;
                const isHighest = city.id === highestNet.id;
                const isLowest = city.id === lowestNet.id && city.migrationData.netMigration < 0;
                const growthPct = city.populationGrowthPct ?? 0;
                
                const formatPopulation = (pop: number): string => {
                  if (pop >= 1000000) return `${(pop / 1000000).toFixed(1)}M`;
                  if (pop >= 1000) return `${(pop / 1000).toFixed(0)}K`;
                  return pop.toString();
                };
                
                return (
                  <TableRow key={city.id}>
                    <TableCell className="font-medium">
                      <div className="flex items-center gap-2">
                        {city.name}
                        {isHighest && (
                          <Badge variant="outline" className="text-xs border-green-500 text-green-700 dark:text-green-300">
                            Fastest Growing
                          </Badge>
                        )}
                        {isLowest && (
                          <Badge variant="outline" className="text-xs border-red-500 text-red-700 dark:text-red-300">
                            Declining
                          </Badge>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-1">
                        <Users className="w-3 h-3 text-muted-foreground" />
                        <span className="font-medium">{formatPopulation(city.population || 0)}</span>
                      </div>
                    </TableCell>
                    <TableCell className="text-right">
                      <span className={`font-medium ${growthPct > 0.5 ? 'text-green-600' : growthPct < -0.1 ? 'text-red-600' : 'text-yellow-600'}`}>
                        {growthPct > 0 ? '+' : ''}{growthPct.toFixed(1)}%/yr
                      </span>
                    </TableCell>
                    <TableCell className="text-right text-green-600">
                      +{city.migrationData.immigration.toLocaleString()}
                    </TableCell>
                    <TableCell className="text-right text-red-600">
                      -{city.migrationData.emigration.toLocaleString()}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-1">
                        {isPositive ? (
                          <TrendingUp className="w-4 h-4 text-green-600" />
                        ) : growthPct < -0.1 ? (
                          <TrendingDown className="w-4 h-4 text-red-600" />
                        ) : (
                          <Minus className="w-4 h-4 text-yellow-600" />
                        )}
                        <span className={`font-semibold ${isPositive ? 'text-green-600' : growthPct < -0.1 ? 'text-red-600' : 'text-yellow-600'}`}>
                          {isPositive ? '+' : ''}{city.migrationData.netMigration.toLocaleString()}
                        </span>
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>

        <div className="mt-4 p-3 bg-muted/50 rounded-lg space-y-2">
          <p className="text-xs text-muted-foreground">
            <strong>Population:</strong> Real data from UN World Urbanization Prospects 2022.
          </p>
          <p className="text-xs text-muted-foreground">
            <strong>Growth Rate:</strong> Real data from UN DESA Population Division projections (2020-2025).
          </p>
          <p className="text-xs text-muted-foreground">
            <strong>Migration:</strong> <em>Modeled estimates</em> - calculated from growth rates assuming ~70% of urban growth is from migration.
          </p>
        </div>
      </CardContent>
    </Card>
  );
}
