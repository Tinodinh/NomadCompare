import { createContext, useContext, useState, useEffect, useCallback, type ReactNode } from 'react';
import type { CityWithMetrics } from '@shared/schema';

interface SelectedCitiesContextType {
  selectedCities: CityWithMetrics[];
  selectedIds: string[];
  addCity: (city: CityWithMetrics) => void;
  removeCity: (cityId: string) => void;
  toggleCity: (city: CityWithMetrics) => void;
  clearCities: () => void;
  isSelected: (cityId: string) => boolean;
  maxSelections: number;
}

const SelectedCitiesContext = createContext<SelectedCitiesContextType | undefined>(undefined);

const STORAGE_KEY = 'selectedCityIds';
const MAX_SELECTIONS = 5;

export function SelectedCitiesProvider({ children }: { children: ReactNode }) {
  const [selectedCities, setSelectedCities] = useState<CityWithMetrics[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [isHydrated, setIsHydrated] = useState(false);

  useEffect(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) {
        const ids = JSON.parse(stored) as string[];
        setSelectedIds(ids);
      }
    } catch (e) {
      console.warn('Failed to load selected cities from localStorage');
    }
    setIsHydrated(true);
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
