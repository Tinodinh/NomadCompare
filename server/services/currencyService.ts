import { db } from "../db";
import { exchangeRatesCache } from "@shared/schema";
import { eq, and, gt } from "drizzle-orm";

const FRANKFURTER_API = "https://api.frankfurter.dev/v1";
const CACHE_TTL_HOURS = 24;

export const SUPPORTED_CURRENCIES = [
  { code: "USD", name: "US Dollar", symbol: "$" },
  { code: "EUR", name: "Euro", symbol: "€" },
  { code: "GBP", name: "British Pound", symbol: "£" },
  { code: "JPY", name: "Japanese Yen", symbol: "¥" },
  { code: "CAD", name: "Canadian Dollar", symbol: "C$" },
  { code: "AUD", name: "Australian Dollar", symbol: "A$" },
  { code: "CHF", name: "Swiss Franc", symbol: "Fr" },
  { code: "CNY", name: "Chinese Yuan", symbol: "¥" },
  { code: "SGD", name: "Singapore Dollar", symbol: "S$" },
  { code: "NZD", name: "New Zealand Dollar", symbol: "NZ$" },
  { code: "MXN", name: "Mexican Peso", symbol: "$" },
  { code: "BRL", name: "Brazilian Real", symbol: "R$" },
  { code: "THB", name: "Thai Baht", symbol: "฿" },
  { code: "INR", name: "Indian Rupee", symbol: "₹" },
  { code: "TWD", name: "Taiwan Dollar", symbol: "NT$" },
  { code: "VND", name: "Vietnamese Dong", symbol: "₫" },
  { code: "KRW", name: "Korean Won", symbol: "₩" },
  { code: "KES", name: "Kenyan Shilling", symbol: "KSh" },
  { code: "ZAR", name: "South African Rand", symbol: "R" },
  { code: "COP", name: "Colombian Peso", symbol: "$" },
];

interface ExchangeRates {
  [currency: string]: number;
}

interface FrankfurterResponse {
  amount: number;
  base: string;
  date: string;
  rates: ExchangeRates;
}

export async function fetchLiveExchangeRates(baseCurrency: string = "USD"): Promise<ExchangeRates> {
  const cacheExpiry = new Date(Date.now() - CACHE_TTL_HOURS * 60 * 60 * 1000);
  
  const cachedRates = await db
    .select()
    .from(exchangeRatesCache)
    .where(
      and(
        eq(exchangeRatesCache.baseCurrency, baseCurrency),
        gt(exchangeRatesCache.fetchedAt, cacheExpiry)
      )
    );

  if (cachedRates.length > 0) {
    const rates: ExchangeRates = {};
    cachedRates.forEach(r => {
      rates[r.targetCurrency] = r.rate;
    });
    rates[baseCurrency] = 1;
    return rates;
  }

  try {
    const targetCurrencies = SUPPORTED_CURRENCIES
      .filter(c => c.code !== baseCurrency)
      .map(c => c.code)
      .join(",");

    const response = await fetch(
      `${FRANKFURTER_API}/latest?base=${baseCurrency}&symbols=${targetCurrencies}`
    );

    if (!response.ok) {
      throw new Error(`Frankfurter API error: ${response.status}`);
    }

    const data: FrankfurterResponse = await response.json();
    
    await db.delete(exchangeRatesCache).where(eq(exchangeRatesCache.baseCurrency, baseCurrency));
    
    const insertPromises = Object.entries(data.rates).map(([currency, rate]) =>
      db.insert(exchangeRatesCache).values({
        baseCurrency,
        targetCurrency: currency,
        rate,
      })
    );
    
    await Promise.all(insertPromises);
    
    const rates = { ...data.rates, [baseCurrency]: 1 };
    return rates;
  } catch (error) {
    console.error("Error fetching exchange rates:", error);
    
    const staleRates = await db
      .select()
      .from(exchangeRatesCache)
      .where(eq(exchangeRatesCache.baseCurrency, baseCurrency));
    
    if (staleRates.length > 0) {
      const rates: ExchangeRates = {};
      staleRates.forEach(r => {
        rates[r.targetCurrency] = r.rate;
      });
      rates[baseCurrency] = 1;
      return rates;
    }
    
    return getStaticFallbackRates(baseCurrency);
  }
}

// Currencies that Frankfurter API doesn't support as base currency
const UNSUPPORTED_BASE_CURRENCIES = ["TWD", "VND", "KRW", "KES", "ZAR", "COP"];

export async function convertCurrency(
  amount: number,
  fromCurrency: string,
  toCurrency: string
): Promise<number> {
  if (fromCurrency === toCurrency) return amount;
  
  // For unsupported base currencies, route through USD
  if (UNSUPPORTED_BASE_CURRENCIES.includes(fromCurrency)) {
    const fallbackRates = getStaticFallbackRates("USD");
    const fromToUsd = 1 / (fallbackRates[fromCurrency] || 1);
    const amountInUsd = amount * fromToUsd;
    
    // If target is USD, we're done
    if (toCurrency === "USD") {
      return amountInUsd;
    }
    
    // Convert USD to target currency
    const usdRates = await fetchLiveExchangeRates("USD");
    const toRate = usdRates[toCurrency] || fallbackRates[toCurrency] || 1;
    return amountInUsd * toRate;
  }
  
  const rates = await fetchLiveExchangeRates(fromCurrency);
  const rate = rates[toCurrency];
  
  if (!rate) {
    // Fallback: route through USD
    const fallbackRates = getStaticFallbackRates("USD");
    const fromToUsd = 1 / (fallbackRates[fromCurrency] || 1);
    const usdToTarget = fallbackRates[toCurrency] || 1;
    return amount * fromToUsd * usdToTarget;
  }
  
  return amount * rate;
}

export function getCurrencyStrength(
  homeCurrency: string,
  destinationCurrency: string,
  rates: ExchangeRates
): { percentDifference: number; isStronger: boolean; description: string } {
  const destRate = rates[destinationCurrency] || 1;
  
  const isStronger = destRate > 1;
  const percentDifference = isStronger 
    ? ((destRate - 1) * 100)
    : ((1 - destRate) * -100);
  
  let description = "";
  const absDiff = Math.abs(percentDifference);
  
  if (absDiff < 1) {
    description = "Nearly equal strength";
  } else if (absDiff < 5) {
    description = isStronger ? "Slightly stronger" : "Slightly weaker";
  } else if (absDiff < 15) {
    description = isStronger ? "Moderately stronger" : "Moderately weaker";
  } else if (absDiff < 30) {
    description = isStronger ? "Significantly stronger" : "Significantly weaker";
  } else {
    description = isStronger ? "Much stronger" : "Much weaker";
  }
  
  return {
    percentDifference,
    isStronger,
    description: `Your currency is ${description.toLowerCase()} than ${destinationCurrency}`,
  };
}

function getStaticFallbackRates(baseCurrency: string): ExchangeRates {
  // Rates as of late 2024 (1 USD = X units of currency)
  const usdRates: ExchangeRates = {
    USD: 1,
    EUR: 0.92,
    GBP: 0.79,
    JPY: 149.50,
    CAD: 1.36,
    AUD: 1.53,
    CHF: 0.88,
    CNY: 7.24,
    SGD: 1.34,
    NZD: 1.64,
    MXN: 17.15,
    BRL: 4.97,
    THB: 35.50,
    INR: 83.12,
    // Additional currencies for cost of living data
    TWD: 32.0,      // Taiwan Dollar
    VND: 24500,     // Vietnamese Dong
    KRW: 1350,      // Korean Won
    KES: 153,       // Kenyan Shilling
    ZAR: 18.5,      // South African Rand
    COP: 4000,      // Colombian Peso
  };

  if (baseCurrency === "USD") {
    return usdRates;
  }

  const baseToUsd = 1 / (usdRates[baseCurrency] || 1);
  const rates: ExchangeRates = {};
  
  Object.entries(usdRates).forEach(([currency, rate]) => {
    rates[currency] = rate * baseToUsd;
  });
  
  return rates;
}
