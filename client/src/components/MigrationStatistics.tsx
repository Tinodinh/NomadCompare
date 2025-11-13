import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { TrendingUp, TrendingDown, ArrowRight, ArrowLeft, Info } from "lucide-react";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";

interface MigrationData {
  year: number;
  immigration: number;
  emigration: number;
  netMigration: number;
}

interface MigrationStatisticsProps {
  cityName: string;
  country: string;
  data: MigrationData[];
}

export default function MigrationStatistics({ cityName, country, data }: MigrationStatisticsProps) {
  const latestYear = data[data.length - 1];
  const netMigration = latestYear.netMigration;
  const isPositive = netMigration > 0;
  
  const fiveYearAverage = data.reduce((sum, d) => sum + d.netMigration, 0) / data.length;
  const totalNetMigration = data.reduce((sum, d) => sum + d.netMigration, 0);

  const getDataSource = (country: string): { name: string; link: string } => {
    const sources: Record<string, { name: string; link: string }> = {
      'United States': { 
        name: 'U.S. Census Bureau ACS', 
        link: 'https://www.census.gov/data/developers/data-sets.html' 
      },
      'United Kingdom': { 
        name: 'ONS Migration Statistics', 
        link: 'https://www.ons.gov.uk/peoplepopulationandcommunity/populationandmigration' 
      },
      'Germany': { 
        name: 'Eurostat Migration Data', 
        link: 'https://ec.europa.eu/eurostat/web/migration-asylum' 
      },
      'Canada': { 
        name: 'Statistics Canada', 
        link: 'https://www.statcan.gc.ca/en/developers' 
      },
      'Australia': { 
        name: 'ABS Migration Statistics', 
        link: 'https://www.abs.gov.au/statistics/people/population/migration-australia' 
      },
      'Japan': { 
        name: 'Statistics Bureau of Japan', 
        link: 'https://www.stat.go.jp/english/data/jinsui/index.html' 
      },
      'Singapore': { 
        name: 'Singapore Dept of Statistics', 
        link: 'https://www.singstat.gov.sg/' 
      },
    };
    
    return sources[country] || { 
      name: 'National Statistics Office', 
      link: '#' 
    };
  };

  const dataSource = getDataSource(country);

  return (
    <Card data-testid="migration-statistics">
      <CardHeader className="pb-3">
        <div className="flex justify-between items-start">
          <div className="flex-1">
            <CardTitle className="text-lg">Net Migration</CardTitle>
            <div className="flex items-center gap-2 mt-1">
              <span className="text-xs text-muted-foreground">
                Data source: {dataSource.name}
              </span>
              <TooltipProvider>
                <Tooltip>
                  <TooltipTrigger>
                    <Info className="w-3 h-3 text-muted-foreground" />
                  </TooltipTrigger>
                  <TooltipContent>
                    <p className="text-xs max-w-xs">
                      Official government statistics from {dataSource.name}.
                      Net migration = Immigration - Emigration
                    </p>
                  </TooltipContent>
                </Tooltip>
              </TooltipProvider>
            </div>
          </div>
          <Badge 
            variant={isPositive ? "default" : "secondary"}
            className={isPositive ? "bg-green-600" : "bg-red-600"}
          >
            {latestYear.year}
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-1 text-muted-foreground text-xs">
              <ArrowRight className="w-3 h-3" />
              <span>Immigration</span>
            </div>
            <p className="text-2xl font-bold text-green-600">
              +{latestYear.immigration.toLocaleString()}
            </p>
          </div>
          
          <div className="space-y-1">
            <div className="flex items-center gap-1 text-muted-foreground text-xs">
              <ArrowLeft className="w-3 h-3" />
              <span>Emigration</span>
            </div>
            <p className="text-2xl font-bold text-red-600">
              -{latestYear.emigration.toLocaleString()}
            </p>
          </div>
        </div>

        <div className="pt-3 border-t">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              {isPositive ? (
                <TrendingUp className="w-5 h-5 text-green-600" />
              ) : (
                <TrendingDown className="w-5 h-5 text-red-600" />
              )}
              <span className="text-sm font-medium text-muted-foreground">Net Migration</span>
            </div>
            <span className={`text-2xl font-bold ${isPositive ? 'text-green-600' : 'text-red-600'}`}>
              {isPositive ? '+' : ''}{netMigration.toLocaleString()}
            </span>
          </div>
          <p className="text-xs text-muted-foreground mt-1">
            {isPositive ? 'Population gaining' : 'Population losing'} people ({latestYear.year})
          </p>
        </div>

        <div className="pt-3 border-t space-y-2">
          <div className="flex justify-between text-sm">
            <span className="text-muted-foreground">5-Year Average</span>
            <span className={`font-semibold ${fiveYearAverage > 0 ? 'text-green-600' : 'text-red-600'}`}>
              {fiveYearAverage > 0 ? '+' : ''}{Math.round(fiveYearAverage).toLocaleString()}
            </span>
          </div>
          <div className="flex justify-between text-sm">
            <span className="text-muted-foreground">5-Year Total</span>
            <span className={`font-semibold ${totalNetMigration > 0 ? 'text-green-600' : 'text-red-600'}`}>
              {totalNetMigration > 0 ? '+' : ''}{totalNetMigration.toLocaleString()}
            </span>
          </div>
        </div>

        <div className="pt-3 border-t">
          <div className="space-y-1">
            <p className="text-xs font-medium text-muted-foreground">Historical Trend</p>
            <div className="flex gap-1">
              {data.map((yearData, i) => {
                const isLast = i === data.length - 1;
                const height = Math.abs(yearData.netMigration) / Math.max(...data.map(d => Math.abs(d.netMigration))) * 100;
                
                return (
                  <TooltipProvider key={i}>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <div className="flex-1 flex flex-col justify-end h-16 cursor-pointer">
                          <div
                            className={`w-full ${yearData.netMigration >= 0 ? 'bg-green-500' : 'bg-red-500'} ${isLast ? 'opacity-100' : 'opacity-60'} rounded-sm transition-all hover:opacity-100`}
                            style={{ height: `${height}%` }}
                          />
                          <span className="text-[10px] text-center text-muted-foreground mt-1">
                            {String(yearData.year).slice(2)}
                          </span>
                        </div>
                      </TooltipTrigger>
                      <TooltipContent>
                        <div className="text-xs">
                          <p className="font-semibold">{yearData.year}</p>
                          <p>Immigration: +{yearData.immigration.toLocaleString()}</p>
                          <p>Emigration: -{yearData.emigration.toLocaleString()}</p>
                          <p className="font-semibold mt-1">
                            Net: {yearData.netMigration >= 0 ? '+' : ''}{yearData.netMigration.toLocaleString()}
                          </p>
                        </div>
                      </TooltipContent>
                    </Tooltip>
                  </TooltipProvider>
                );
              })}
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
