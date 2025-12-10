import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import ScoreBadge from "./ScoreBadge";
import CategoryScoreBar from "./CategoryScoreBar";
import { X, MapPin, Users, TrendingUp, TrendingDown, Minus, Info } from "lucide-react";
import type { CityWithMetrics, PopulationTier } from "@shared/schema";
import { CATEGORY_LABELS } from "@shared/schema";

interface ComparisonCardProps {
  city: CityWithMetrics;
  customScore?: number;
  onRemove?: () => void;
}

function formatPopulation(pop: number): string {
  if (pop >= 1000000) return `${(pop / 1000000).toFixed(1)}M`;
  if (pop >= 1000) return `${(pop / 1000).toFixed(0)}K`;
  return pop.toString();
}

function formatTier(tier: PopulationTier): string {
  switch (tier) {
    case 'mega': return 'Mega City';
    case 'large': return 'Large';
    case 'medium': return 'Medium';
    case 'small': return 'Small';
    case 'town': return 'Town';
    default: return tier;
  }
}

export default function ComparisonCard({ city, customScore, onRemove }: ComparisonCardProps) {
  const metrics = city.metrics;
  const displayScore = customScore ?? metrics?.overallScore ?? 0;
  const growthPct = city.populationGrowthPct ?? 0;
  const tier = city.populationTier;
  const isModeled = city.metricsDataSource?.reliability === 'modeled';

  const categories = [
    { key: 'economic', value: metrics?.economicScore ?? 0 },
    { key: 'housing', value: metrics?.housingScore ?? 0 },
    { key: 'health', value: metrics?.healthScore ?? 0 },
    { key: 'safety', value: metrics?.safetyScore ?? 0 },
    { key: 'education', value: metrics?.educationScore ?? 0 },
    { key: 'transportation', value: metrics?.transportationScore ?? 0 },
    { key: 'environment', value: metrics?.environmentScore ?? 0 },
    { key: 'culture', value: metrics?.cultureScore ?? 0 },
    { key: 'governance', value: metrics?.governanceScore ?? 0 },
    { key: 'infrastructure', value: metrics?.infrastructureScore ?? 0 },
  ];

  const GrowthIcon = growthPct > 0.5 ? TrendingUp : growthPct < -0.1 ? TrendingDown : Minus;
  const growthColor = growthPct > 0.5 ? 'text-green-500' : growthPct < -0.1 ? 'text-red-500' : 'text-yellow-500';

  return (
    <Card data-testid={`comparison-card-${city.id}`}>
      <CardHeader className="pb-3">
        <div className="flex justify-between items-start gap-2">
          <div className="flex-1 min-w-0">
            <CardTitle className="text-xl font-semibold truncate">{city.name}</CardTitle>
            <div className="flex items-center gap-1 text-sm text-muted-foreground mt-1">
              <MapPin className="w-3 h-3" />
              <span className="truncate">{city.country}</span>
            </div>
          </div>
          {onRemove && (
            <Button
              size="icon"
              variant="ghost"
              onClick={onRemove}
              data-testid={`button-remove-${city.id}`}
            >
              <X className="w-4 h-4" />
            </Button>
          )}
        </div>
        
        {/* Population & Growth Info */}
        <div className="mt-2 flex items-center justify-between text-xs text-muted-foreground">
          <div className="flex items-center gap-1">
            <Users className="w-3 h-3" />
            <span>{formatPopulation(city.population || 0)}</span>
            {tier && <span className="text-muted-foreground/70">({formatTier(tier)})</span>}
          </div>
          <div className={`flex items-center gap-1 ${growthColor}`}>
            <GrowthIcon className="w-3 h-3" />
            <span>{growthPct > 0 ? '+' : ''}{growthPct.toFixed(1)}%/yr</span>
          </div>
        </div>
        
        <div className="mt-3 flex justify-center">
          <ScoreBadge score={displayScore} size="lg" />
        </div>
        
        {/* Data Source Label */}
        {isModeled && (
          <div className="mt-2 flex justify-center">
            <Tooltip>
              <TooltipTrigger asChild>
                <Badge variant="outline" className="text-xs gap-1 cursor-help">
                  <Info className="w-3 h-3" />
                  Modeled Scores
                </Badge>
              </TooltipTrigger>
              <TooltipContent>
                <p className="text-xs max-w-48">
                  Quality scores are modeled from composite indices including Numbeo, OECD, and World Bank data.
                </p>
              </TooltipContent>
            </Tooltip>
          </div>
        )}
      </CardHeader>
      <CardContent className="space-y-3">
        {categories.map((cat) => (
          <CategoryScoreBar
            key={cat.key}
            category={CATEGORY_LABELS[cat.key as keyof typeof CATEGORY_LABELS]}
            score={cat.value}
          />
        ))}
      </CardContent>
    </Card>
  );
}
