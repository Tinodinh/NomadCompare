import { createContext, useContext, useState, useEffect, useCallback, type ReactNode } from 'react';
import type { CityWithMetrics, PopulationTier, DataSourceInfo } from '@shared/schema';

interface SelectedCitiesContextType {
  selectedCities: CityWithMetrics[];
  selectedIds: string[];
  addCity: (city: CityWithMetrics) => void;
  removeCity: (cityId: string) => void;
  toggleCity: (city: CityWithMetrics) => void;
  clearCities: () => void;
  isSelected: (cityId: string) => boolean;
  isLoading: boolean;
  maxSelections: number;
}

const SelectedCitiesContext = createContext<SelectedCitiesContextType | undefined>(undefined);

const STORAGE_KEY = 'selectedCityIds';
const MAX_SELECTIONS = 6;

interface ApiCityData {
  id: string;
  name: string;
  country: string;
  population: number;
  populationGrowthPct?: number;
  populationTier?: PopulationTier;
  latitude: number;
  longitude: number;
  region?: string;
  dataSource?: DataSourceInfo;
  metricsDataSource?: DataSourceInfo;
  metrics: {
    economicScore: number;
    housingScore: number;
    healthScore: number;
    safetyScore: number;
    educationScore: number;
    transportationScore: number;
    environmentScore: number;
    cultureScore: number;
    governanceScore: number;
    infrastructureScore: number;
    overallScore: number;
  };
}

function transformToCityWithMetrics(city: ApiCityData): CityWithMetrics {
  return {
    id: city.id,
    name: city.name,
    country: city.country,
    population: city.population,
    populationGrowthPct: city.populationGrowthPct,
    populationTier: city.populationTier,
    latitude: city.latitude,
    longitude: city.longitude,
    lastUpdated: new Date(),
    dataSource: city.dataSource,
    metricsDataSource: city.metricsDataSource,
    metrics: {
      id: city.id,
      cityId: city.id,
      ...city.metrics,
      lastUpdated: new Date(),
    },
  };
}

export function SelectedCitiesProvider({ children }: { children: ReactNode }) {
  const [selectedCities, setSelectedCities] = useState<CityWithMetrics[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [isHydrated, setIsHydrated] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const hydrateFromStorage = async () => {
      try {
        const stored = localStorage.getItem(STORAGE_KEY);
        if (stored) {
          const ids = JSON.parse(stored) as string[];
          if (ids.length > 0) {
            const cityPromises = ids.map(async (id) => {
              try {
                const res = await fetch(`/api/cities/${id}`);
                if (res.ok) {
                  const data = await res.json();
                  if (data && data.id && data.metrics) {
                    return transformToCityWithMetrics(data as ApiCityData);
                  }
                }
              } catch (e) {
                console.warn(`Failed to fetch city ${id}:`, e);
              }
              return null;
            });
            const cities = await Promise.all(cityPromises);
            const validCities = cities.filter((c): c is CityWithMetrics => c !== null);
            setSelectedCities(validCities);
            setSelectedIds(validCities.map(c => c.id));
          }
        }
      } catch (e) {
        console.warn('Failed to load selected cities from localStorage:', e);
      }
      setIsHydrated(true);
      setIsLoading(false);
    };
    
    hydrateFromStorage();
  }, []);

  useEffect(() => {
    if (isHydrated) {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(selectedIds));
      } catch (e) {
        console.warn('Failed to save selected cities to localStorage');
      }
    }
  }, [selectedIds, isHydrated]);

  const addCity = useCallback((city: CityWithMetrics) => {
    setSelectedCities(prev => {
      if (prev.some(c => c.id === city.id)) return prev;
      if (prev.length >= MAX_SELECTIONS) return prev;
      return [...prev, city];
    });
    setSelectedIds(prev => {
      if (prev.includes(city.id)) return prev;
      if (prev.length >= MAX_SELECTIONS) return prev;
      return [...prev, city.id];
    });
  }, []);

  const removeCity = useCallback((cityId: string) => {
    setSelectedCities(prev => prev.filter(c => c.id !== cityId));
    setSelectedIds(prev => prev.filter(id => id !== cityId));
  }, []);

  const toggleCity = useCallback((city: CityWithMetrics) => {
    const isCurrentlySelected = selectedIds.includes(city.id);
    if (isCurrentlySelected) {
      removeCity(city.id);
    } else {
      addCity(city);
    }
  }, [selectedIds, addCity, removeCity]);

  const clearCities = useCallback(() => {
    setSelectedCities([]);
    setSelectedIds([]);
  }, []);

  const isSelected = useCallback((cityId: string) => {
    return selectedIds.includes(cityId);
  }, [selectedIds]);

  return (
    <SelectedCitiesContext.Provider
      value={{
        selectedCities,
        selectedIds,
        addCity,
        removeCity,
        toggleCity,
        clearCities,
        isSelected,
        isLoading,
        maxSelections: MAX_SELECTIONS,
      }}
    >
      {children}
    </SelectedCitiesContext.Provider>
  );
}

export function useSelectedCities() {
  const context = useContext(SelectedCitiesContext);
  if (context === undefined) {
    throw new Error('useSelectedCities must be used within a SelectedCitiesProvider');
  }
  return context;
}
