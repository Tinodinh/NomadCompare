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
import { Info } from "lucide-react";

interface CostComparisonTableProps {
  cities: CityWithMetrics[];
}

interface CostOfLivingData {
  cityName: string;
  country: string;
  currency: string;
  totalMonthlyCost: number;
  budgetTotal: number;
  valueTotal: number;
  luxuryTotal: number;
  categories: Array<{
    category: string;
    label: string;
    averageCost: number;
    items: Array<{ name: string; averagePrice: number }>;
  }>;
  source: string;
  isLiveData: boolean;
}

export default function CostComparisonTable({ cities }: CostComparisonTableProps) {
  const [selectedCurrency, setSelectedCurrency] = useState("USD");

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

  // Build cost data map
  const costDataMap = useMemo(() => {
    const map: Record<string, Record<string, number>> = {};
    cities.forEach((city, i) => {
      const data = costQueries[i]?.data;
      if (data?.categories) {
        const costs: Record<string, number> = {};
        data.categories.forEach(cat => {
          costs[cat.category] = cat.averageCost;
        });
        // Map to our display categories
        map[city.id] = {
          rent: costs['rent'] || 1500,
          food: costs['food'] || 400,
          transport: costs['transportation'] || 100,
          internet: (costs['internet'] || 100) * 0.6,
          phone: (costs['internet'] || 100) * 0.4,
          utilities: costs['utilities'] || 150,
          healthcare: costs['healthcare'] || 200,
        };
      } else {
        // Default estimates based on housing score
        const housingScore = city.metrics?.housingScore || 50;
        const baseRent = 3000 - (housingScore * 20); // Higher score = lower rent
        map[city.id] = {
          rent: baseRent,
          food: baseRent * 0.15,
          transport: baseRent * 0.05,
          internet: 50,
          phone: 45,
          utilities: baseRent * 0.06,
          healthcare: baseRent * 0.1,
        };
      }
    });
    return map;
  }, [cities, costQueries]);

  const getCostData = (cityId: string) => {
    return costDataMap[cityId] || { rent: 2000, food: 500, transport: 100, internet: 50, phone: 45, utilities: 150, healthcare: 400 };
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

  return (
    <Card data-testid="cost-comparison-table">
      <CardHeader>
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
      </CardHeader>
      <CardContent>
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-40">Category</TableHead>
                {cities.map((city) => (
                  <TableHead key={city.id} className="text-right">
                    {city.name}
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
            </TableBody>
          </Table>
        </div>
        
        {selectedCurrency !== "USD" && (
          <p className="text-xs text-muted-foreground text-center mt-4">
            Exchange rate: 1 USD = {exchangeRates[selectedCurrency].toFixed(4)} {selectedCurrency}
          </p>
        )}

        <div className="mt-4 p-3 bg-muted/50 rounded-lg flex items-center justify-between">
          <p className="text-xs text-muted-foreground">
            <strong>Data Source:</strong> {hasLiveData ? 'RapidAPI Cost of Living' : 'Modeled Estimates (2024)'}
          </p>
          {hasLiveData && (
            <Badge variant="outline" className="text-xs gap-1">
              <Info className="w-3 h-3" />
              Live Data
            </Badge>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
