import { type City, type CityWithMetrics, type QualityMetrics, type DetailedMetric } from "@shared/schema";

export interface IStorage {
  getCities(): Promise<CityWithMetrics[]>;
  getCity(id: string): Promise<CityWithMetrics | undefined>;
  searchCities(query: string): Promise<CityWithMetrics[]>;
}

export class MemStorage implements IStorage {
  private cities: Map<string, CityWithMetrics>;

  constructor() {
    this.cities = new Map();
  }

  async getCities(): Promise<CityWithMetrics[]> {
    return Array.from(this.cities.values());
  }

  async getCity(id: string): Promise<CityWithMetrics | undefined> {
    return this.cities.get(id);
  }

  async searchCities(query: string): Promise<CityWithMetrics[]> {
    const lowerQuery = query.toLowerCase();
    return Array.from(this.cities.values()).filter(
      (city) =>
        city.name.toLowerCase().includes(lowerQuery) ||
        city.country.toLowerCase().includes(lowerQuery)
    );
  }
}

export const storage = new MemStorage();
