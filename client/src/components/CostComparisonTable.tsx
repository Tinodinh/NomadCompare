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
import { useState } from "react";
import type { CityWithMetrics } from "@shared/schema";

interface CostComparisonTableProps {
  cities: CityWithMetrics[];
}

export default function CostComparisonTable({ cities }: CostComparisonTableProps) {
  const [selectedCurrency, setSelectedCurrency] = useState("USD");

  //todo: remove mock functionality - get real cost data from API
  const getCostData = (cityId: string) => {
    const mockData: Record<string, Record<string, number>> = {
      '1': { rent: 2800, food: 650, transport: 150, internet: 65, phone: 55, utilities: 180, healthcare: 450 },
      '2': { rent: 1500, food: 450, transport: 120, internet: 45, phone: 40, utilities: 140, healthcare: 300 },
      '4': { rent: 3200, food: 800, transport: 100, internet: 50, phone: 45, utilities: 160, healthcare: 500 },
    };
    return mockData[cityId] || { rent: 2000, food: 500, transport: 100, internet: 50, phone: 45, utilities: 150, healthcare: 400 };
  };

  //todo: remove mock functionality - fetch real exchange rates from API
  const exchangeRates: Record<string, number> = {
    USD: 1,
    EUR: 0.92,
    GBP: 0.79,
    JPY: 149.50,
    CAD: 1.35,
    AUD: 1.52,
    CHF: 0.88,
    CNY: 7.24,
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
      </CardContent>
    </Card>
  );
}
