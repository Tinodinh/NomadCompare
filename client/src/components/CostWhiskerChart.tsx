interface CostWhiskerChartProps {
  label?: string;
  budgetCost: number;
  valueCost: number;
  luxuryCost: number;
  selectedMode: "budget" | "value" | "luxury";
  currencySymbol: string;
}

export default function CostWhiskerChart({
  label = "Category",
  budgetCost,
  valueCost,
  luxuryCost,
  selectedMode,
  currencySymbol,
}: CostWhiskerChartProps) {
  const safeLabel = label || "Category";
  const min = budgetCost || 0;
  const max = luxuryCost || 0;
  const range = max - min;
  
  if (range <= 0) {
    return (
      <div className="flex items-center justify-between py-2">
        <span className="text-sm font-medium truncate flex-1 mr-2">{safeLabel}</span>
        <span className="text-sm font-semibold">
          {currencySymbol}{(valueCost || 0).toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 0 })}
        </span>
      </div>
    );
  }

  const budgetPercent = 0;
  const valuePercent = ((valueCost - min) / range) * 100;
  const luxuryPercent = 100;

  const selectedValue = selectedMode === "budget" ? budgetCost : 
                        selectedMode === "luxury" ? luxuryCost : valueCost;
  const selectedPercent = selectedMode === "budget" ? budgetPercent :
                          selectedMode === "luxury" ? luxuryPercent : valuePercent;

  const formatAmount = (amount: number) => 
    amount.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 0 });

  return (
    <div className="py-2" data-testid={`whisker-chart-${safeLabel.toLowerCase().replace(/\s+/g, '-')}`}>
      <div className="flex items-center justify-between mb-1">
        <span className="text-sm font-medium truncate flex-1 mr-2">{safeLabel}</span>
        <span className="text-sm font-semibold text-primary">
          {currencySymbol}{formatAmount(selectedValue)}
        </span>
      </div>
      
      <div className="relative h-4">
        <div className="absolute inset-y-1.5 left-0 right-0 bg-muted rounded-full h-1" />
        
        <div 
          className="absolute inset-y-1.5 bg-gradient-to-r from-green-400 via-yellow-400 to-red-400 rounded-full h-1"
          style={{ left: '0%', right: '0%' }}
        />
        
        <div 
          className="absolute top-0 h-4 w-0.5 bg-green-600 rounded-full"
          style={{ left: `${budgetPercent}%`, transform: 'translateX(-50%)' }}
          title={`Budget: ${currencySymbol}${formatAmount(budgetCost)}`}
        />
        
        <div 
          className="absolute top-0 h-4 w-0.5 bg-yellow-600 rounded-full"
          style={{ left: `${valuePercent}%`, transform: 'translateX(-50%)' }}
          title={`Value: ${currencySymbol}${formatAmount(valueCost)}`}
        />
        
        <div 
          className="absolute top-0 h-4 w-0.5 bg-red-600 rounded-full"
          style={{ left: `${luxuryPercent}%`, transform: 'translateX(-50%)' }}
          title={`Luxury: ${currencySymbol}${formatAmount(luxuryCost)}`}
        />
        
        <div 
          className="absolute top-1/2 w-3 h-3 rounded-full bg-primary border-2 border-background shadow-md transition-all duration-200"
          style={{ 
            left: `${selectedPercent}%`, 
            transform: 'translate(-50%, -50%)',
          }}
          data-testid="whisker-selected-marker"
        />
      </div>
      
      <div className="flex justify-between text-[10px] text-muted-foreground mt-0.5">
        <span>{currencySymbol}{formatAmount(budgetCost)}</span>
        <span>{currencySymbol}{formatAmount(luxuryCost)}</span>
      </div>
    </div>
  );
}
