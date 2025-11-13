import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useState } from "react";
import { DollarSign, Home, ShoppingCart, Wifi, Smartphone, Zap, Heart } from "lucide-react";

interface CostItem {
  category: string;
  amount: number;
  icon: React.ReactNode;
}

interface CostOfLivingBreakdownProps {
  cityName: string;
  baseCurrency?: string;
}

export default function CostOfLivingBreakdown({ 
  cityName, 
  baseCurrency = "USD" 
}: CostOfLivingBreakdownProps) {
  const [selectedCurrency, setSelectedCurrency] = useState(baseCurrency);

  //todo: remove mock functionality - get real cost data from API
  const baseCosts: CostItem[] = [
    { category: "Rent (1BR)", amount: 2800, icon: <Home className="w-4 h-4" /> },
    { category: "Food & Groceries", amount: 650, icon: <ShoppingCart className="w-4 h-4" /> },
    { category: "Transportation", amount: 150, icon: <DollarSign className="w-4 h-4" /> },
    { category: "Internet", amount: 65, icon: <Wifi className="w-4 h-4" /> },
    { category: "Cell Phone", amount: 55, icon: <Smartphone className="w-4 h-4" /> },
    { category: "Utilities", amount: 180, icon: <Zap className="w-4 h-4" /> },
    { category: "Healthcare", amount: 450, icon: <Heart className="w-4 h-4" /> },
  ];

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

  const convertCurrency = (amount: number, toCurrency: string): number => {
    return amount * exchangeRates[toCurrency];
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
  const totalCost = baseCosts.reduce((sum, item) => sum + item.amount, 0);
  const convertedTotal = convertCurrency(totalCost, selectedCurrency);

  const formatAmount = (amount: number): string => {
    const converted = convertCurrency(amount, selectedCurrency);
    if (selectedCurrency === "JPY" || selectedCurrency === "CNY") {
      return converted.toFixed(0);
    }
    return converted.toFixed(2);
  };

  return (
    <Card data-testid="cost-of-living-breakdown">
      <CardHeader>
        <div className="flex justify-between items-start gap-4">
          <div className="flex-1">
            <CardTitle className="text-lg">Monthly Cost of Living</CardTitle>
            <p className="text-sm text-muted-foreground mt-1">
              Median costs in {cityName}
            </p>
          </div>
          <Select value={selectedCurrency} onValueChange={setSelectedCurrency}>
            <SelectTrigger className="w-32" data-testid="select-currency">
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
      <CardContent className="space-y-3">
        {baseCosts.map((item, index) => (
          <div
            key={index}
            className="flex justify-between items-center py-2 border-b last:border-b-0"
            data-testid={`cost-item-${item.category.toLowerCase().replace(/\s+/g, '-')}`}
          >
            <div className="flex items-center gap-2">
              <div className="text-muted-foreground">{item.icon}</div>
              <span className="text-sm font-medium">{item.category}</span>
            </div>
            <span className="text-sm font-semibold">
              {selectedCurrencyInfo?.symbol}{formatAmount(item.amount)}
            </span>
          </div>
        ))}
        
        <div className="pt-3 border-t-2 flex justify-between items-center">
          <span className="text-base font-bold">Total Monthly Cost</span>
          <span className="text-lg font-bold text-primary">
            {selectedCurrencyInfo?.symbol}
            {selectedCurrency === "JPY" || selectedCurrency === "CNY"
              ? convertedTotal.toFixed(0)
              : convertedTotal.toFixed(2)}
          </span>
        </div>

        {selectedCurrency !== baseCurrency && (
          <p className="text-xs text-muted-foreground text-center pt-2">
            Base currency: {baseCurrency}. Exchange rate: 1 {baseCurrency} = {exchangeRates[selectedCurrency].toFixed(4)} {selectedCurrency}
          </p>
        )}
      </CardContent>
    </Card>
  );
}
