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
import { TrendingUp, TrendingDown } from "lucide-react";
import type { CityWithMetrics } from "@shared/schema";

interface MigrationComparisonTableProps {
  cities: CityWithMetrics[];
}

export default function MigrationComparisonTable({ cities }: MigrationComparisonTableProps) {
  //todo: remove mock functionality - get real migration data from official APIs
  const getMigrationData = (cityId: string) => {
    const mockData: Record<string, any> = {
      '1': { immigration: 55000, emigration: 28000, netMigration: 27000 },
      '2': { immigration: 120000, emigration: 95000, netMigration: 25000 },
      '4': { immigration: 180000, emigration: 85000, netMigration: 95000 },
    };
    return mockData[cityId] || { immigration: 40000, emigration: 35000, netMigration: 5000 };
  };

  const enrichedCities = cities.map(city => ({
    ...city,
    migrationData: getMigrationData(city.id),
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
        <CardTitle className="text-lg">Net Migration Comparison</CardTitle>
        <p className="text-sm text-muted-foreground mt-1">
          Annual immigration and emigration statistics
        </p>
      </CardHeader>
      <CardContent>
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>City</TableHead>
                <TableHead className="text-right">Immigration</TableHead>
                <TableHead className="text-right">Emigration</TableHead>
                <TableHead className="text-right">Net Migration</TableHead>
                <TableHead className="text-center">Trend</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {enrichedCities.map((city) => {
                const isPositive = city.migrationData.netMigration > 0;
                const isHighest = city.id === highestNet.id;
                const isLowest = city.id === lowestNet.id && city.migrationData.netMigration < 0;
                
                return (
                  <TableRow key={city.id}>
                    <TableCell className="font-medium">
                      <div className="flex items-center gap-2">
                        {city.name}
                        {isHighest && (
                          <Badge variant="outline" className="text-xs border-green-500 text-green-700 dark:text-green-300">
                            Highest Growth
                          </Badge>
                        )}
                        {isLowest && (
                          <Badge variant="outline" className="text-xs border-red-500 text-red-700 dark:text-red-300">
                            Declining
                          </Badge>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="text-right text-green-600 font-medium">
                      +{city.migrationData.immigration.toLocaleString()}
                    </TableCell>
                    <TableCell className="text-right text-red-600 font-medium">
                      -{city.migrationData.emigration.toLocaleString()}
                    </TableCell>
                    <TableCell className="text-right">
                      <span className={`font-semibold ${isPositive ? 'text-green-600' : 'text-red-600'}`}>
                        {isPositive ? '+' : ''}{city.migrationData.netMigration.toLocaleString()}
                      </span>
                    </TableCell>
                    <TableCell className="text-center">
                      {isPositive ? (
                        <TrendingUp className="w-5 h-5 text-green-600 mx-auto" />
                      ) : (
                        <TrendingDown className="w-5 h-5 text-red-600 mx-auto" />
                      )}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>

        <div className="mt-4 p-3 bg-muted/50 rounded-lg space-y-2">
          <p className="text-xs text-muted-foreground">
            <strong>Data Sources:</strong> U.S. Census Bureau (ACS), Eurostat, ONS, Statistics Canada, ABS
          </p>
          <p className="text-xs text-muted-foreground">
            <strong>Net Migration:</strong> Immigration minus Emigration. Positive values indicate population growth through migration.
          </p>
        </div>
      </CardContent>
    </Card>
  );
}
