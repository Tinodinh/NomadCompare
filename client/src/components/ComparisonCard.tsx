import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import ScoreBadge from "./ScoreBadge";
import CategoryScoreBar from "./CategoryScoreBar";
import { X, MapPin } from "lucide-react";
import type { CityWithMetrics } from "@shared/schema";
import { CATEGORY_LABELS } from "@shared/schema";

interface ComparisonCardProps {
  city: CityWithMetrics;
  customScore?: number;
  onRemove?: () => void;
}

export default function ComparisonCard({ city, customScore, onRemove }: ComparisonCardProps) {
  const metrics = city.metrics;
  const displayScore = customScore ?? metrics?.overallScore ?? 0;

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
        <div className="mt-3 flex justify-center">
          <ScoreBadge score={displayScore} size="lg" />
        </div>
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
