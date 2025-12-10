import type { Express } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import { 
  fetchLiveExchangeRates, 
  convertCurrency, 
  getCurrencyStrength,
  SUPPORTED_CURRENCIES 
} from "./services/currencyService";
import { getCostOfLiving, getApiUsageStats } from "./services/costOfLivingService";
import { getVisaData, getAllCountriesWithVisaData, getWelcomeScoreRanking, getCountryByCity } from "./services/visaService";

export async function registerRoutes(app: Express): Promise<Server> {
  app.get("/api/currencies", async (req, res) => {
    try {
      res.json({ currencies: SUPPORTED_CURRENCIES });
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch currencies" });
    }
  });

  app.get("/api/exchange-rates", async (req, res) => {
    try {
      const baseCurrency = (req.query.base as string) || "USD";
      const rates = await fetchLiveExchangeRates(baseCurrency);
      res.json({ base: baseCurrency, rates });
    } catch (error) {
      console.error("Exchange rates error:", error);
      res.status(500).json({ error: "Failed to fetch exchange rates" });
    }
  });

  app.get("/api/currency-strength", async (req, res) => {
    try {
      const homeCurrency = (req.query.home as string) || "USD";
      const destinationCurrency = (req.query.destination as string) || "EUR";
      
      const rates = await fetchLiveExchangeRates(homeCurrency);
      const strength = getCurrencyStrength(homeCurrency, destinationCurrency, rates);
      
      res.json({
        homeCurrency,
        destinationCurrency,
        ...strength,
      });
    } catch (error) {
      console.error("Currency strength error:", error);
      res.status(500).json({ error: "Failed to calculate currency strength" });
    }
  });

  app.get("/api/cost-of-living/:cityName", async (req, res) => {
    try {
      const { cityName } = req.params;
      const country = (req.query.country as string) || "United States";
      const currency = (req.query.currency as string) || "USD";
      
      const data = await getCostOfLiving(cityName, country, currency);
      res.json(data);
    } catch (error) {
      console.error("Cost of living error:", error);
      res.status(500).json({ error: "Failed to fetch cost of living data" });
    }
  });

  app.get("/api/api-usage", async (req, res) => {
    try {
      const stats = await getApiUsageStats();
      res.json(stats);
    } catch (error) {
      console.error("API usage error:", error);
      res.status(500).json({ error: "Failed to fetch API usage stats" });
    }
  });

  app.get("/api/visa/:countryOrCity", async (req, res) => {
    try {
      const { countryOrCity } = req.params;
      const countryParam = req.query.country as string | undefined;
      
      let country = countryParam || countryOrCity;
      
      if (!getVisaData(country)) {
        const mappedCountry = getCountryByCity(countryOrCity);
        if (mappedCountry) {
          country = mappedCountry;
        }
      }
      
      const data = getVisaData(country);
      if (!data) {
        res.status(404).json({ error: "Visa data not available for this location" });
        return;
      }
      res.json(data);
    } catch (error) {
      console.error("Visa data error:", error);
      res.status(500).json({ error: "Failed to fetch visa data" });
    }
  });

  app.get("/api/visa-ranking", async (req, res) => {
    try {
      const ranking = getWelcomeScoreRanking();
      res.json({ ranking, countries: getAllCountriesWithVisaData() });
    } catch (error) {
      console.error("Visa ranking error:", error);
      res.status(500).json({ error: "Failed to fetch visa ranking" });
    }
  });

  const httpServer = createServer(app);

  return httpServer;
}
