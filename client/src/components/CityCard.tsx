import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import ScoreBadge from "./ScoreBadge";
import { MapPin, Plus, Check } from "lucide-react";
import type { CityWithMetrics } from "@shared/schema";

interface CityCardProps {
  city: CityWithMetrics;
  isSelected?: boolean;
  onToggleSelect?: (city: CityWithMetrics) => void;
}

export default function CityCard({ city, isSelected = false, onToggleSelect }: CityCardProps) {
  const overallScore = city.metrics?.overallScore ?? 0;

  return (
    <Card className="hover-elevate transition-all" data-testid={`card-city-${city.id}`}>
      <CardHeader className="pb-3">
        <div className="flex justify-between items-start gap-2">
          <div className="flex-1 min-w-0">
            <CardTitle className="text-lg font-semibold truncate" data-testid={`text-city-name-${city.id}`}>
              {city.name}
            </CardTitle>
            <div className="flex items-center gap-1 text-sm text-muted-foreground mt-1">
              <MapPin className="w-3 h-3" />
              <span className="truncate" data-testid={`text-country-${city.id}`}>{city.country}</span>
            </div>
          </div>
          <ScoreBadge score={overallScore} size="sm" showLabel={false} />
        </div>
      </CardHeader>
      <CardContent>
        <div className="space-y-3">
          {city.population && (
            <div className="text-sm text-muted-foreground">
              Population: {city.population.toLocaleString()}
            </div>
          )}
          
          {onToggleSelect && (
            <Button
              size="sm"
              variant={isSelected ? "default" : "outline"}
              onClick={() => onToggleSelect(city)}
              className="w-full"
              data-testid={`button-${isSelected ? 'remove' : 'add'}-city-${city.id}`}
            >
              {isSelected ? (
                <>
                  <Check className="w-4 h-4 mr-1" /> Selected
                </>
              ) : (
                <>
                  <Plus className="w-4 h-4 mr-1" /> Add to Compare
                </>
              )}
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
