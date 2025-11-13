import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { TrendingUp, TrendingDown } from "lucide-react";

interface PopulationDataPoint {
  year: number;
  population: number;
}

interface PopulationGrowthChartProps {
  cityName: string;
  data: PopulationDataPoint[];
}

export default function PopulationGrowthChart({ cityName, data }: PopulationGrowthChartProps) {
  const sortedData = [...data].sort((a, b) => a.year - b.year);
  const firstYear = sortedData[0];
  const lastYear = sortedData[sortedData.length - 1];
  const totalGrowth = lastYear.population - firstYear.population;
  const growthRate = ((totalGrowth / firstYear.population) * 100).toFixed(2);
  const isGrowing = totalGrowth > 0;
  
  const maxPopulation = Math.max(...sortedData.map(d => d.population));
  const minPopulation = Math.min(...sortedData.map(d => d.population));
  const range = maxPopulation - minPopulation;

  const getYPosition = (population: number): number => {
    return ((maxPopulation - population) / range) * 80 + 10;
  };

  const points = sortedData.map((d, i) => ({
    x: (i / (sortedData.length - 1)) * 90 + 5,
    y: getYPosition(d.population),
  }));

  const pathData = points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');

  return (
    <Card data-testid="population-growth-chart">
      <CardHeader className="pb-3">
        <CardTitle className="text-lg">Population Growth (5 Years)</CardTitle>
        <div className="flex items-center gap-2 mt-2">
          {isGrowing ? (
            <TrendingUp className="w-5 h-5 text-green-600" />
          ) : (
            <TrendingDown className="w-5 h-5 text-red-600" />
          )}
          <span className={`text-sm font-semibold ${isGrowing ? 'text-green-600' : 'text-red-600'}`}>
            {isGrowing ? '+' : ''}{growthRate}% ({isGrowing ? '+' : ''}{totalGrowth.toLocaleString()})
          </span>
          <span className="text-sm text-muted-foreground">
            {firstYear.year} - {lastYear.year}
          </span>
        </div>
      </CardHeader>
      <CardContent>
        <div className="relative">
          <svg width="100%" height="200" viewBox="0 0 100 100" preserveAspectRatio="none">
            <defs>
              <linearGradient id="gradient" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="hsl(var(--primary))" stopOpacity="0.2" />
                <stop offset="100%" stopColor="hsl(var(--primary))" stopOpacity="0.05" />
              </linearGradient>
            </defs>

            <path
              d={`${pathData} L ${points[points.length - 1].x} 100 L ${points[0].x} 100 Z`}
              fill="url(#gradient)"
            />

            <path
              d={pathData}
              fill="none"
              stroke="hsl(var(--primary))"
              strokeWidth="0.5"
            />

            {points.map((point, i) => (
              <circle
                key={i}
                cx={point.x}
                cy={point.y}
                r="1"
                fill="hsl(var(--primary))"
              />
            ))}
          </svg>

          <div className="flex justify-between mt-2 text-xs text-muted-foreground">
            {sortedData.map((d, i) => (
              <div key={i} className="flex flex-col items-center">
                <span className="font-semibold">{d.year}</span>
                <span>{(d.population / 1000000).toFixed(2)}M</span>
              </div>
            ))}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
