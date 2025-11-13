import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import CategoryScoreBar from "@/components/CategoryScoreBar";
import { ChevronDown, ChevronUp, ExternalLink } from "lucide-react";
import type { DetailedMetric } from "@shared/schema";

interface ExpandableCategoryCardProps {
  categoryName: string;
  score: number;
  metrics: DetailedMetric[];
}

export default function ExpandableCategoryCard({
  categoryName,
  score,
  metrics,
}: ExpandableCategoryCardProps) {
  const [isExpanded, setIsExpanded] = useState(false);

  const getScoreColor = (score: number): string => {
    if (score >= 80) return "text-green-600";
    if (score >= 60) return "text-yellow-600";
    return "text-red-600";
  };

  const getMetricContext = (metricName: string, value: number, unit: string): { 
    interpretation: string; 
    isGood: boolean;
  } => {
    const lower = metricName.toLowerCase();
    
    if (lower.includes('crime') || lower.includes('homicide') || lower.includes('theft')) {
      return {
        interpretation: value < 300 ? 'Low crime rate' : value < 600 ? 'Moderate crime rate' : 'High crime rate',
        isGood: value < 300
      };
    }
    
    if (lower.includes('air quality') || lower.includes('aqi')) {
      return {
        interpretation: value <= 50 ? 'Good air quality' : value <= 100 ? 'Moderate air quality' : 'Poor air quality',
        isGood: value <= 50
      };
    }
    
    if (lower.includes('income') || lower.includes('wage')) {
      return {
        interpretation: value >= 75000 ? 'High income' : value >= 50000 ? 'Moderate income' : 'Low income',
        isGood: value >= 75000
      };
    }
    
    if (lower.includes('unemployment')) {
      return {
        interpretation: value <= 4 ? 'Low unemployment' : value <= 7 ? 'Moderate unemployment' : 'High unemployment',
        isGood: value <= 4
      };
    }
    
    if (lower.includes('rent') || lower.includes('housing cost')) {
      return {
        interpretation: value <= 1500 ? 'Affordable' : value <= 2500 ? 'Moderate cost' : 'Expensive',
        isGood: value <= 1500
      };
    }
    
    if (lower.includes('hospital') || lower.includes('doctor') || lower.includes('physician')) {
      return {
        interpretation: value >= 300 ? 'Excellent coverage' : value >= 200 ? 'Good coverage' : 'Limited coverage',
        isGood: value >= 300
      };
    }
    
    if (lower.includes('school') || lower.includes('student') || lower.includes('teacher')) {
      return {
        interpretation: value <= 15 ? 'Excellent ratio' : value <= 20 ? 'Good ratio' : 'High ratio',
        isGood: value <= 15
      };
    }
    
    if (lower.includes('transit') || lower.includes('commute')) {
      return {
        interpretation: value <= 25 ? 'Short commute' : value <= 35 ? 'Moderate commute' : 'Long commute',
        isGood: value <= 25
      };
    }
    
    return {
      interpretation: 'Standard metric',
      isGood: true
    };
  };

  return (
    <Card 
      className="cursor-pointer hover-elevate active-elevate-2 transition-all"
      onClick={() => setIsExpanded(!isExpanded)}
      data-testid={`expandable-category-${categoryName.toLowerCase()}`}
    >
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <CardTitle className="text-lg">{categoryName}</CardTitle>
          <div className="flex items-center gap-2">
            <span className={`text-2xl font-bold ${getScoreColor(score)}`}>
              {score}
            </span>
            {isExpanded ? (
              <ChevronUp className="w-5 h-5 text-muted-foreground" />
            ) : (
              <ChevronDown className="w-5 h-5 text-muted-foreground" />
            )}
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <CategoryScoreBar category="" score={score} showValue={false} />
        
        {isExpanded && (
          <div className="pt-3 border-t space-y-3 animate-in fade-in slide-in-from-top-2 duration-300">
            <p className="text-sm font-medium text-muted-foreground">
              Contributing Metrics ({metrics.length})
            </p>
            
            <div className="space-y-3">
              {metrics.map((metric, index) => {
                const metricValue = metric.metricValue ?? 0;
                const metricUnit = metric.metricUnit ?? '';
                const context = getMetricContext(metric.metricName, metricValue, metricUnit);
                
                return (
                  <div 
                    key={metric.id} 
                    className="p-3 rounded-lg bg-muted/50 space-y-2"
                    data-testid={`metric-${index}`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex-1">
                        <p className="font-medium text-sm">{metric.metricName}</p>
                        <div className="flex items-center gap-2 mt-1">
                          <Badge 
                            variant={context.isGood ? "default" : "secondary"}
                            className={context.isGood ? "bg-green-600" : "bg-amber-600"}
                          >
                            {context.interpretation}
                          </Badge>
                        </div>
                      </div>
                      <div className="text-right">
                        <p className="text-lg font-bold">
                          {metricValue.toLocaleString()}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {metricUnit}
                        </p>
                      </div>
                    </div>
                    
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-muted-foreground">
                        Source: {metric.source}
                      </span>
                      <span className="text-muted-foreground">
                        Updated: {metric.lastUpdated ? new Date(metric.lastUpdated).toLocaleDateString() : 'N/A'}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
            
            {metrics.length === 0 && (
              <div className="text-center py-4 text-sm text-muted-foreground">
                No detailed metrics available for this category yet
              </div>
            )}
          </div>
        )}
        
        {!isExpanded && metrics.length > 0 && (
          <div className="text-center">
            <p className="text-xs text-muted-foreground">
              Click to view {metrics.length} contributing metric{metrics.length !== 1 ? 's' : ''}
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
