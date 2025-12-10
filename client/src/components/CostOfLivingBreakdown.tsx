import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { 
  DollarSign, 
  Home, 
  ShoppingCart, 
  Wifi, 
  Smartphone, 
  Zap, 
  Heart,
  Bus,
  TrendingUp,
  TrendingDown,
  Minus,
  RefreshCw,
  AlertCircle,
  PartyPopper
} from "lucide-react";

interface Currency {
  code: string;
  name: string;
  symbol: string;
}

interface CostItem {
  name: string;
  averagePrice: number;
  minPrice?: number;
  maxPrice?: number;
}

interface CostCategory {
  category: string;
  label: string;
  items: CostItem[];
  averageCost: number;
}

interface CostOfLivingData {
  cityName: string;
  country: string;
  currency: string;
  categories: CostCategory[];
  totalMonthlyCost: number;
  source: string;
  lastUpdated: string;
  isLiveData: boolean;
}

interface CurrencyStrength {
  homeCurrency: string;
  destinationCurrency: string;
  percentDifference: number;
  isStronger: boolean;
  description: string;
}

interface CostOfLivingBreakdownProps {
  cityName: string;
  country?: string;
  baseCurrency?: string;
}

const CATEGORY_ICONS: Record<string, React.ReactNode> = {
  rent: <Home className="w-4 h-4" />,
  food: <ShoppingCart className="w-4 h-4" />,
  transportation: <Bus className="w-4 h-4" />,
  utilities: <Zap className="w-4 h-4" />,
  internet: <Wifi className="w-4 h-4" />,
  healthcare: <Heart className="w-4 h-4" />,
  entertainment: <PartyPopper className="w-4 h-4" />,
};

export default function CostOfLivingBreakdown({ 
  cityName, 
  country = "United States",
  baseCurrency = "USD" 
}: CostOfLivingBreakdownProps) {
  const [homeCurrency, setHomeCurrency] = useState(baseCurrency);
  const [displayCurrency, setDisplayCurrency] = useState(baseCurrency);

  const { data: currencies } = useQuery<{ currencies: Currency[] }>({
    queryKey: ['/api/currencies'],
  });

  const { data: costData, isLoading: costLoading, error: costError } = useQuery<CostOfLivingData>({
    queryKey: ['/api/cost-of-living', cityName, country, displayCurrency],
    queryFn: async () => {
      const res = await fetch(
        `/api/cost-of-living/${encodeURIComponent(cityName)}?country=${encodeURIComponent(country)}&currency=${displayCurrency}`
      );
      if (!res.ok) throw new Error('Failed to fetch cost data');
      return res.json();
    },
  });

  const { data: strengthData } = useQuery<CurrencyStrength>({
    queryKey: ['/api/currency-strength', homeCurrency, displayCurrency],
    queryFn: async () => {
      const res = await fetch(
        `/api/currency-strength?home=${homeCurrency}&destination=${displayCurrency}`
      );
      if (!res.ok) throw new Error('Failed to fetch currency strength');
      return res.json();
    },
    enabled: homeCurrency !== displayCurrency,
  });

  const getCurrencySymbol = (code: string): string => {
    const currency = currencies?.currencies?.find(c => c.code === code);
    return currency?.symbol || code;
  };

  const formatAmount = (amount: number): string => {
    if (displayCurrency === "JPY" || displayCurrency === "CNY" || displayCurrency === "INR") {
      return Math.round(amount).toLocaleString();
    }
    return amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  };

  if (costLoading) {
    return (
      <Card data-testid="cost-of-living-breakdown">
        <CardHeader>
          <CardTitle className="text-lg">Monthly Cost of Living</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {[1, 2, 3, 4, 5].map(i => (
            <Skeleton key={i} className="h-10 w-full" />
          ))}
        </CardContent>
      </Card>
    );
  }

  if (costError) {
    return (
      <Card data-testid="cost-of-living-breakdown">
        <CardHeader>
          <CardTitle className="text-lg">Monthly Cost of Living</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex items-center gap-2 text-destructive">
            <AlertCircle className="w-4 h-4" />
            <span>Failed to load cost data</span>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card data-testid="cost-of-living-breakdown">
      <CardHeader>
        <div className="flex flex-wrap justify-between items-start gap-4">
          <div className="flex-1 min-w-0">
            <CardTitle className="text-lg">Monthly Cost of Living</CardTitle>
            <p className="text-sm text-muted-foreground mt-1">
              Median costs in {cityName}
            </p>
            <div className="flex items-center gap-2 mt-2">
              {costData?.isLiveData ? (
                <Badge variant="default" className="bg-green-600 text-xs">
                  <RefreshCw className="w-3 h-3 mr-1" />
                  Live Data
                </Badge>
              ) : (
                <Badge variant="secondary" className="text-xs">
                  Static Estimates
                </Badge>
              )}
              <span className="text-xs text-muted-foreground">
                {costData?.source}
              </span>
            </div>
          </div>
          
          <div className="flex flex-col gap-2">
            <div className="flex items-center gap-2">
              <span className="text-xs text-muted-foreground">Display in:</span>
              <Select value={displayCurrency} onValueChange={setDisplayCurrency}>
                <SelectTrigger className="w-28" data-testid="select-display-currency">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {currencies?.currencies?.map((currency) => (
                    <SelectItem key={currency.code} value={currency.code}>
                      {currency.code}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            
            <div className="flex items-center gap-2">
              <span className="text-xs text-muted-foreground">My currency:</span>
              <Select value={homeCurrency} onValueChange={setHomeCurrency}>
                <SelectTrigger className="w-28" data-testid="select-home-currency">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {currencies?.currencies?.map((currency) => (
                    <SelectItem key={currency.code} value={currency.code}>
                      {currency.code}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        </div>

        {strengthData && homeCurrency !== displayCurrency && (
          <div className={`mt-4 p-3 rounded-lg border ${
            strengthData.isStronger 
              ? 'bg-green-50 dark:bg-green-950/20 border-green-200 dark:border-green-800' 
              : 'bg-amber-50 dark:bg-amber-950/20 border-amber-200 dark:border-amber-800'
          }`}>
            <div className="flex items-center gap-2">
              {strengthData.isStronger ? (
                <TrendingUp className="w-5 h-5 text-green-600" />
              ) : Math.abs(strengthData.percentDifference) < 1 ? (
                <Minus className="w-5 h-5 text-gray-500" />
              ) : (
                <TrendingDown className="w-5 h-5 text-amber-600" />
              )}
              <div>
                <p className={`text-sm font-medium ${
                  strengthData.isStronger 
                    ? 'text-green-900 dark:text-green-100' 
                    : 'text-amber-900 dark:text-amber-100'
                }`}>
                  {strengthData.description}
                </p>
                <p className="text-xs text-muted-foreground">
                  {Math.abs(strengthData.percentDifference).toFixed(1)}% difference in purchasing power
                </p>
              </div>
            </div>
          </div>
        )}
      </CardHeader>
      
      <CardContent className="space-y-3">
        {costData?.categories?.map((category, index) => (
          <div
            key={category.category}
            className="flex justify-between items-center py-2 border-b last:border-b-0"
            data-testid={`cost-category-${category.category}`}
          >
            <div className="flex items-center gap-2">
              <div className="text-muted-foreground">
                {CATEGORY_ICONS[category.category] || <DollarSign className="w-4 h-4" />}
              </div>
              <div>
                <span className="text-sm font-medium">{category.label}</span>
                <p className="text-xs text-muted-foreground">
                  {category.items.length} item{category.items.length !== 1 ? 's' : ''}
                </p>
              </div>
            </div>
            <div className="text-right">
              <span className="text-sm font-semibold">
                {getCurrencySymbol(displayCurrency)}{formatAmount(category.averageCost)}
              </span>
              {category.items[0]?.minPrice && category.items[0]?.maxPrice && (
                <p className="text-xs text-muted-foreground">
                  Range: {getCurrencySymbol(displayCurrency)}{formatAmount(category.items[0].minPrice)} - {getCurrencySymbol(displayCurrency)}{formatAmount(category.items[0].maxPrice)}
                </p>
              )}
            </div>
          </div>
        ))}
        
        <div className="pt-3 border-t-2 flex justify-between items-center">
          <span className="text-base font-bold">Total Monthly Cost</span>
          <span className="text-lg font-bold text-primary">
            {getCurrencySymbol(displayCurrency)}
            {formatAmount(costData?.totalMonthlyCost || 0)}
          </span>
        </div>

        {homeCurrency !== displayCurrency && costData?.totalMonthlyCost && (
          <div className="text-center pt-2 space-y-1">
            <p className="text-sm font-medium">
              In your currency ({homeCurrency}): approximately{' '}
              <span className="text-primary font-bold">
                {getCurrencySymbol(homeCurrency)}
                {formatAmount(
                  costData.totalMonthlyCost / 
                  (strengthData ? Math.pow(1 + strengthData.percentDifference / 100, -1) : 1)
                )}
              </span>
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
