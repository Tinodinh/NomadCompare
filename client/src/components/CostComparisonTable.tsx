import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { useState, useMemo } from "react";
import { useQuery, useQueries } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import type { CityWithMetrics } from "@shared/schema";
import { Info, TrendingUp, TrendingDown, Minus, Server, Database, HelpCircle } from "lucide-react";

interface CostComparisonTableProps {
  cities: CityWithMetrics[];
}

type ConfidenceLevel = 'high' | 'medium' | 'low' | 'estimate';

interface CostOfLivingData {
  cityName: string;
  country: string;
  currency: string;
  totalMonthlyCost: number;
  budgetTotal: number;
  valueTotal: number;
  luxuryTotal: number;
  costTrendPct: number;
  categories: Array<{
    category: string;
    label: string;
    averageCost: number;
    items: Array<{ name: string; averagePrice: number }>;
  }>;
  source: string;
  isLiveData: boolean;
  confidence?: ConfidenceLevel;
  confidenceScore?: number;
  confidenceMethod?: 'curated' | 'validated_api' | 'regional_estimate' | 'default';
  confidenceNote?: string;
}

type LifestyleTier = 'budget' | 'value' | 'luxury';

export default function CostComparisonTable({ cities }: CostComparisonTableProps) {
  const [selectedCurrency, setSelectedCurrency] = useState("USD");
  const [lifestyleTier, setLifestyleTier] = useState<LifestyleTier>("value");

  // Fetch exchange rates
  const { data: exchangeData } = useQuery<{ base: string; rates: Record<string, number> }>({
    queryKey: ['/api/exchange-rates', 'USD'],
  });

  const exchangeRates = exchangeData?.rates || {
    USD: 1,
    EUR: 0.92,
    GBP: 0.79,
    JPY: 149.50,
    CAD: 1.35,
    AUD: 1.52,
    CHF: 0.88,
    CNY: 7.24,
  };

  // Fetch cost of living for each city using useQueries (stable hook count)
  const costQueries = useQueries({
    queries: cities.map(city => ({
      queryKey: ['/api/cost-of-living', city.name, city.country],
      queryFn: async (): Promise<CostOfLivingData> => {
        const url = `/api/cost-of-living/${encodeURIComponent(city.name)}?country=${encodeURIComponent(city.country)}&currency=USD`;
        const res = await apiRequest('GET', url);
        return res.json();
      },
      staleTime: 1000 * 60 * 60, // 1 hour
    })),
  });

  const isLoading = costQueries.some(q => q.isLoading);
  const hasLiveData = costQueries.some(q => q.data?.isLiveData);

  // Build cost data map with tier-specific costs
  const costDataMap = useMemo(() => {
    const map: Record<string, Record<string, { budget: number; value: number; luxury: number }>> = {};
    cities.forEach((city, i) => {
      const data = costQueries[i]?.data;
      if (data?.categories) {
        const costs: Record<string, { budget: number; value: number; luxury: number }> = {};
        data.categories.forEach(cat => {
          // Use tier-specific costs from API if available
          const avg = cat.averageCost || 0;
          costs[cat.category] = {
            budget: (cat as any).budgetCost || avg * 0.7,
            value: (cat as any).valueCost || avg,
            luxury: (cat as any).luxuryCost || avg * 1.4,
          };
        });
        // Map to our display categories
        const internetData = costs['internet'] || { budget: 60, value: 100, luxury: 150 };
        map[city.id] = {
          rent: costs['rent'] || { budget: 1000, value: 1500, luxury: 2500 },
          food: costs['food'] || { budget: 280, value: 400, luxury: 600 },
          transport: costs['transportation'] || { budget: 70, value: 100, luxury: 180 },
          internet: { budget: internetData.budget * 0.6, value: internetData.value * 0.6, luxury: internetData.luxury * 0.6 },
          phone: { budget: internetData.budget * 0.4, value: internetData.value * 0.4, luxury: internetData.luxury * 0.4 },
          utilities: costs['utilities'] || { budget: 100, value: 150, luxury: 220 },
          healthcare: costs['healthcare'] || { budget: 140, value: 200, luxury: 350 },
        };
      } else {
        // Default estimates based on housing score
        const housingScore = city.metrics?.housingScore || 50;
        const baseRent = 3000 - (housingScore * 20); // Higher score = lower rent
        map[city.id] = {
          rent: { budget: baseRent * 0.7, value: baseRent, luxury: baseRent * 1.5 },
          food: { budget: baseRent * 0.1, value: baseRent * 0.15, luxury: baseRent * 0.22 },
          transport: { budget: baseRent * 0.03, value: baseRent * 0.05, luxury: baseRent * 0.08 },
          internet: { budget: 35, value: 50, luxury: 80 },
          phone: { budget: 30, value: 45, luxury: 70 },
          utilities: { budget: baseRent * 0.04, value: baseRent * 0.06, luxury: baseRent * 0.09 },
          healthcare: { budget: baseRent * 0.07, value: baseRent * 0.1, luxury: baseRent * 0.15 },
        };
      }
    });
    return map;
  }, [cities, costQueries]);

  const getCostData = (cityId: string): Record<string, number> => {
    const tierData = costDataMap[cityId];
    if (!tierData) {
      return { rent: 2000, food: 500, transport: 100, internet: 50, phone: 45, utilities: 150, healthcare: 400 };
    }
    // Return costs for selected tier
    const result: Record<string, number> = {};
    for (const [key, tiers] of Object.entries(tierData)) {
      result[key] = tiers[lifestyleTier];
    }
    return result;
  };

  const currencies = [
    { code: "USD", symbol: "$", name: "US Dollar" },
    { code: "EUR", symbol: "€", name: "Euro" },
    { code: "GBP", symbol: "£", name: "British Pound" },
    { code: "JPY", symbol: "¥", name: "Japanese Yen" },
    { code: "CAD", symbol: "CA$", name: "Canadian Dollar" },
    { code: "AUD", symbol: "A$", name: "Australian Dollar" },
    { code: "CHF", symbol: "CHF", name: "Swiss Franc" },
    { code: "CNY", symbol: "¥", name: "Chinese Yuan" },
  ];

  const selectedCurrencyInfo = currencies.find(c => c.code === selectedCurrency);

  const convertCurrency = (amount: number): number => {
    return amount * exchangeRates[selectedCurrency];
  };

  const formatAmount = (amount: number): string => {
    const converted = convertCurrency(amount);
    if (selectedCurrency === "JPY" || selectedCurrency === "CNY") {
      return converted.toFixed(0);
    }
    return converted.toFixed(0);
  };

  const categories = [
    { key: 'rent', label: 'Rent (1BR)' },
    { key: 'food', label: 'Food & Groceries' },
    { key: 'transport', label: 'Transportation' },
    { key: 'internet', label: 'Internet' },
    { key: 'phone', label: 'Cell Phone' },
    { key: 'utilities', label: 'Utilities' },
    { key: 'healthcare', label: 'Healthcare' },
  ];

  const getCityTotal = (cityId: string): number => {
    const costs = getCostData(cityId);
    return Object.values(costs).reduce((sum, val) => sum + val, 0);
  };

  const getLowestCost = (category: string): number => {
    return Math.min(...cities.map(city => getCostData(city.id)[category]));
  };

  const lifestyleTiers = [
    { value: 'budget' as LifestyleTier, label: 'Budget', description: 'Lower-cost options' },
    { value: 'value' as LifestyleTier, label: 'Value', description: 'Mid-range choices' },
    { value: 'luxury' as LifestyleTier, label: 'Luxury', description: 'Premium lifestyle' },
  ];

  // Get cost trend for a city
  const getCostTrend = (cityIndex: number): number => {
    return costQueries[cityIndex]?.data?.costTrendPct ?? 2.5;
  };

  // Get confidence info for a city's cost data
  const getConfidenceInfo = (cityIndex: number): { 
    confidence: ConfidenceLevel; 
    label: string; 
    tooltip: string;
  } => {
    const data = costQueries[cityIndex]?.data;
    if (!data) return { confidence: 'estimate', label: 'Est.', tooltip: 'Fallback estimate' };
    
    const confidence = data.confidence || 'estimate';
    const note = data.confidenceNote || '';
    
    switch (confidence) {
      case 'high':
        return { confidence: 'high', label: 'Verified', tooltip: 'Numbeo-verified research data' };
      case 'medium':
        return { confidence: 'medium', label: 'Good', tooltip: 'Validated estimate' };
      case 'low':
        return { confidence: 'low', label: 'Regional', tooltip: note || 'Regional baseline estimate' };
      case 'estimate':
      default:
        return { confidence: 'estimate', label: 'Est.', tooltip: note || 'Rough estimate' };
    }
  };

  // Render confidence badge with tooltip
  const renderConfidenceBadge = (cityIndex: number, cityId: string) => {
    const info = getConfidenceInfo(cityIndex);
    
    const badgeClasses: Record<ConfidenceLevel, string> = {
      high: 'bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300',
      medium: 'bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-300',
      low: 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-300',
      estimate: 'bg-gray-100 text-gray-600 dark:bg-gray-800/50 dark:text-gray-400',
    };
    
    const icons: Record<ConfidenceLevel, typeof Database> = {
      high: Database,
      medium: Server,
      low: Info,
      estimate: HelpCircle,
    };
    
    const Icon = icons[info.confidence];
    
    return (
      <span 
        className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-xs font-medium ${badgeClasses[info.confidence]}`}
        title={info.tooltip}
        data-testid={`badge-confidence-${cityId}`}
      >
        <Icon className="w-3 h-3" />
        <span>{info.label}</span>
      </span>
    );
  };

  // Render cost trend indicator
  const renderTrendIndicator = (trendPct: number) => {
    if (trendPct > 5) {
      return (
        <span className="flex items-center gap-1 text-red-600">
          <TrendingUp className="w-4 h-4" />
          <span className="font-medium">+{trendPct.toFixed(1)}%</span>
        </span>
      );
    } else if (trendPct > 2) {
      return (
        <span className="flex items-center gap-1 text-amber-600">
          <TrendingUp className="w-4 h-4" />
          <span className="font-medium">+{trendPct.toFixed(1)}%</span>
        </span>
      );
    } else if (trendPct > 0) {
      return (
        <span className="flex items-center gap-1 text-muted-foreground">
          <Minus className="w-4 h-4" />
          <span>+{trendPct.toFixed(1)}%</span>
        </span>
      );
    } else if (trendPct > -2) {
      return (
        <span className="flex items-center gap-1 text-muted-foreground">
          <Minus className="w-4 h-4" />
          <span>{trendPct.toFixed(1)}%</span>
        </span>
      );
    } else {
      return (
        <span className="flex items-center gap-1 text-green-600">
          <TrendingDown className="w-4 h-4" />
          <span className="font-medium">{trendPct.toFixed(1)}%</span>
        </span>
      );
    }
  };

  return (
    <Card data-testid="cost-comparison-table">
      <CardHeader>
        <div className="flex flex-col gap-4">
          <div className="flex justify-between items-start gap-4">
            <div className="flex-1">
              <CardTitle className="text-lg">Monthly Cost of Living Comparison</CardTitle>
              <p className="text-sm text-muted-foreground mt-1">
                Compare living expenses across cities
              </p>
            </div>
            <Select value={selectedCurrency} onValueChange={setSelectedCurrency}>
              <SelectTrigger className="w-32" data-testid="select-currency-comparison">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {currencies.map((currency) => (
                  <SelectItem key={currency.code} value={currency.code}>
                    {currency.code} {currency.symbol}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-sm font-medium">Lifestyle:</span>
            <div className="flex gap-1">
              {lifestyleTiers.map((tier) => (
                <button
                  key={tier.value}
                  onClick={() => setLifestyleTier(tier.value)}
                  className={`px-3 py-1.5 text-sm rounded-md transition-colors ${
                    lifestyleTier === tier.value
                      ? 'bg-primary text-primary-foreground'
                      : 'bg-muted hover-elevate'
                  }`}
                  data-testid={`tier-${tier.value}`}
                >
                  {tier.label}
                </button>
              ))}
            </div>
            <span className="text-xs text-muted-foreground ml-2">
              {lifestyleTiers.find(t => t.value === lifestyleTier)?.description}
            </span>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-40">Category</TableHead>
                {cities.map((city, index) => (
                  <TableHead key={city.id} className="text-right">
                    <div className="flex flex-col items-end gap-1">
                      <span>{city.name}</span>
                      {renderConfidenceBadge(index, city.id)}
                    </div>
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {categories.map((category) => {
                const lowestCost = getLowestCost(category.key);
                return (
                  <TableRow key={category.key}>
                    <TableCell className="font-medium">{category.label}</TableCell>
                    {cities.map((city) => {
                      const cost = getCostData(city.id)[category.key];
                      const isLowest = cost === lowestCost;
                      return (
                        <TableCell 
                          key={city.id} 
                          className={`text-right ${isLowest ? 'text-green-600 font-semibold' : ''}`}
                        >
                          {selectedCurrencyInfo?.symbol}{formatAmount(cost)}
                        </TableCell>
                      );
                    })}
                  </TableRow>
                );
              })}
              <TableRow className="border-t-2 font-bold">
                <TableCell>Total Monthly</TableCell>
                {cities.map((city) => {
                  const total = getCityTotal(city.id);
                  const lowestTotal = Math.min(...cities.map(c => getCityTotal(c.id)));
                  const isLowest = total === lowestTotal;
                  return (
                    <TableCell 
                      key={city.id} 
                      className={`text-right text-lg ${isLowest ? 'text-green-600' : ''}`}
                    >
                      {selectedCurrencyInfo?.symbol}{formatAmount(total)}
                    </TableCell>
                  );
                })}
              </TableRow>
              <TableRow className="bg-muted/30">
                <TableCell className="font-medium">
                  <span className="flex items-center gap-1">
                    Cost Trend
                    <span className="text-xs text-muted-foreground">(YoY)</span>
                  </span>
                </TableCell>
                {cities.map((city, index) => {
                  const trend = getCostTrend(index);
                  return (
                    <TableCell key={city.id} className="text-right">
                      {renderTrendIndicator(trend)}
                    </TableCell>
                  );
                })}
              </TableRow>
            </TableBody>
          </Table>
        </div>
        
        {selectedCurrency !== "USD" && (
          <p className="text-xs text-muted-foreground text-center mt-4">
            Exchange rate: 1 USD = {exchangeRates[selectedCurrency].toFixed(4)} {selectedCurrency}
          </p>
        )}

        <div className="mt-4 p-3 bg-muted/50 rounded-lg">
          <div className="flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
            <span className="font-medium">Data Quality:</span>
            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300">
              <Database className="w-3 h-3" />
              Verified
            </span>
            <span className="text-muted-foreground">= Numbeo research</span>
            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-300">
              <Server className="w-3 h-3" />
              Good
            </span>
            <span className="text-muted-foreground">= Validated API</span>
            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-300">
              <Info className="w-3 h-3" />
              Regional
            </span>
            <span className="text-muted-foreground">= Baseline estimate</span>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
