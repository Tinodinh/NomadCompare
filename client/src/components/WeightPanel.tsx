import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import WeightSlider from "./WeightSlider";
import { DEFAULT_WEIGHTS, CATEGORY_LABELS } from "@shared/schema";
import { RotateCcw, Calculator } from "lucide-react";

interface WeightPanelProps {
  weights: Record<string, number>;
  onChange: (weights: Record<string, number>) => void;
  onApply?: () => void;
}

export default function WeightPanel({ weights, onChange, onApply }: WeightPanelProps) {
  const total = Object.values(weights).reduce((sum, w) => sum + w, 0);
  const isValid = Math.abs(total - 1.0) < 0.01;

  const handleWeightChange = (category: string, newValue: number) => {
    const oldValue = weights[category];
    const diff = newValue - oldValue;
    
    const otherCategories = Object.keys(weights).filter(c => c !== category);
    const otherTotal = otherCategories.reduce((sum, c) => sum + weights[c], 0);
    
    const newWeights = { ...weights, [category]: newValue };
    
    if (otherTotal > 0) {
      otherCategories.forEach(c => {
        const proportion = weights[c] / otherTotal;
        newWeights[c] = Math.max(0, weights[c] - (diff * proportion));
      });
    }
    
    const actualTotal = Object.values(newWeights).reduce((sum, w) => sum + w, 0);
    const normalized = Object.fromEntries(
      Object.entries(newWeights).map(([k, v]) => [k, v / actualTotal])
    );
    
    onChange(normalized);
  };

  const handleReset = () => {
    onChange(DEFAULT_WEIGHTS);
  };

  return (
    <Card data-testid="weight-panel">
      <CardHeader className="pb-3">
        <div className="flex justify-between items-center">
          <CardTitle className="text-lg">Customize Weights</CardTitle>
          <Button
            variant="ghost"
            size="sm"
            onClick={handleReset}
            data-testid="button-reset-weights"
          >
            <RotateCcw className="w-4 h-4 mr-1" />
            Reset
          </Button>
        </div>
        <p className="text-sm text-muted-foreground">
          Adjust the importance of each category
        </p>
      </CardHeader>
      <CardContent className="space-y-4">
        <ScrollArea className="h-[40vh] pr-3" style={{ maxHeight: '40vh' }}>
          <div className="space-y-4 pr-4">
            {Object.entries(CATEGORY_LABELS).map(([key, label]) => (
              <WeightSlider
                key={key}
                category={label}
                weight={weights[key] || 0}
                onChange={(value) => handleWeightChange(key, value)}
              />
            ))}
          </div>
        </ScrollArea>
        
        <div className="pt-2 border-t">
          <div className="flex justify-between items-center mb-2">
            <span className="text-sm font-medium">Total</span>
            <span className={`text-sm font-semibold ${isValid ? 'text-green-600' : 'text-destructive'}`}>
              {Math.round(total * 100)}%
            </span>
          </div>
          
          {onApply && (
            <Button
              className="w-full"
              onClick={onApply}
              disabled={!isValid}
              data-testid="button-apply-weights"
            >
              <Calculator className="w-4 h-4 mr-2" />
              Recalculate Scores
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
