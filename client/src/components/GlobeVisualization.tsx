import { useEffect, useRef, useState, useMemo, useCallback } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Users, TrendingUp, TrendingDown, Minus, MapPin, X, Globe as GlobeIcon, Info, Loader2 } from "lucide-react";
import { Link } from "wouter";
import type { CityWithMetrics, PopulationTier } from "@shared/schema";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

// Check if WebGL is available
function isWebGLAvailable(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    return !!(
      window.WebGLRenderingContext &&
      (canvas.getContext('webgl') || canvas.getContext('experimental-webgl'))
    );
  } catch (e) {
    return false;
  }
}

interface GlobeVisualizationProps {
  cities: CityWithMetrics[];
  selectedCities: CityWithMetrics[];
  onToggleSelect: (city: CityWithMetrics) => void;
  maxSelections?: number;
  searchQuery?: string;
}

interface CityPoint {
  id: string;
  name: string;
  country: string;
  lat: number;
  lng: number;
  population: number;
  populationGrowthPct: number;
  populationTier: PopulationTier;
  overallScore: number;
  color: string;
  size: number;
  city: CityWithMetrics;
  isMatching: boolean;
  isSelected: boolean;
}

// Get color based on population growth rate (diverging palette)
// Red = decline, Yellow = stable, Green = growth
function getGrowthColor(growthPct: number): string {
  if (growthPct <= -0.5) return "#ef4444";   // red-500 (significant decline)
  if (growthPct <= -0.1) return "#f97316";   // orange-500 (mild decline)
  if (growthPct <= 0.5) return "#eab308";    // yellow-500 (stable)
  if (growthPct <= 1.5) return "#84cc16";    // lime-500 (moderate growth)
  if (growthPct <= 2.5) return "#22c55e";    // green-500 (strong growth)
  return "#10b981";                           // emerald-500 (rapid growth)
}

// Get bubble size based on population tier
function getTierSize(tier: PopulationTier): number {
  switch (tier) {
    case 'mega': return 1.2;    // 10M+
    case 'large': return 1.0;   // 5-10M
    case 'medium': return 0.75; // 1-5M
    case 'small': return 0.55;  // 100K-1M
    case 'town': return 0.35;   // <100K
    default: return 0.5;
  }
}

// Fallback function for when tier is not provided
function getPopulationTier(population: number): PopulationTier {
  if (population >= 10000000) return 'mega';
  if (population >= 5000000) return 'large';
  if (population >= 1000000) return 'medium';
  if (population >= 100000) return 'small';
  return 'town';
}

// Format tier for display
function formatTier(tier: PopulationTier): string {
  switch (tier) {
    case 'mega': return 'Mega (10M+)';
    case 'large': return 'Large (5-10M)';
    case 'medium': return 'Medium (1-5M)';
    case 'small': return 'Small (100K-1M)';
    case 'town': return 'Town (<100K)';
    default: return tier;
  }
}

// Generate deterministic visitor data based on city properties
function generateVisitorData(city: CityWithMetrics): { visitors: number; visitorRatio: number } {
  const pop = city.population || 100000;
  const cultureScore = city.metrics?.cultureScore || 50;
  const safetyScore = city.metrics?.safetyScore || 50;
  
  // Higher culture/safety scores attract more tourists
  const attractionFactor = (cultureScore + safetyScore) / 100;
  
  // Use city id hash for deterministic randomness
  let hash = 0;
  for (let i = 0; i < city.id.length; i++) {
    hash = ((hash << 5) - hash) + city.id.charCodeAt(i);
    hash = hash & hash;
  }
  const pseudoRandom = Math.abs(hash % 100) / 100;
  
  // Visitors range from 5% to 300% of population based on tourism appeal
  const baseVisitorRate = 0.1 + (attractionFactor * 2) + (pseudoRandom * 0.5);
  const visitors = Math.round(pop * baseVisitorRate);
  const visitorRatio = visitors / pop;
  
  return { visitors, visitorRatio };
}

// Fallback card component for non-WebGL environments
function CityListFallback({ 
  cities, 
  selectedCities, 
  onToggleSelect,
  maxSelections
}: { 
  cities: CityWithMetrics[]; 
  selectedCities: CityWithMetrics[]; 
  onToggleSelect: (city: CityWithMetrics) => void;
  maxSelections: number;
}) {
  const formatNumber = (num: number): string => {
    if (num >= 1000000) return `${(num / 1000000).toFixed(1)}M`;
    if (num >= 1000) return `${(num / 1000).toFixed(0)}K`;
    return num.toString();
  };

  return (
    <div data-testid="globe-container">
      <div className="mb-4 p-4 bg-muted/50 rounded-lg border" data-testid="globe-legend">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <GlobeIcon className="w-5 h-5 text-muted-foreground" />
            <span className="text-sm font-medium" data-testid="globe-city-count">{cities.length} cities worldwide</span>
          </div>
          <div className="flex flex-wrap gap-4 items-center text-xs">
            <div className="flex gap-2 items-center">
              <span className="text-muted-foreground">Growth:</span>
              <div className="flex items-center gap-1"><div className="w-3 h-3 rounded-full bg-red-500"></div><span>Decline</span></div>
              <div className="flex items-center gap-1"><div className="w-3 h-3 rounded-full bg-yellow-500"></div><span>Stable</span></div>
              <div className="flex items-center gap-1"><div className="w-3 h-3 rounded-full bg-green-500"></div><span>Growth</span></div>
            </div>
            <div className="flex gap-2 items-center">
              <span className="text-muted-foreground">Size:</span>
              <div className="flex items-center gap-1"><div className="w-2 h-2 rounded-full bg-foreground/50"></div><span>Town</span></div>
              <div className="flex items-center gap-1"><div className="w-3 h-3 rounded-full bg-foreground/50"></div><span>Medium</span></div>
              <div className="flex items-center gap-1"><div className="w-4 h-4 rounded-full bg-foreground/50"></div><span>Mega</span></div>
            </div>
          </div>
        </div>
        <div className="mt-2 flex items-center gap-1 text-xs text-muted-foreground">
          <Info className="w-3 h-3" />
          <span>Growth rates from UN DESA estimates. Quality scores are modeled.</span>
        </div>
      </div>
      
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3">
        {cities.slice(0, 50).map(city => {
          const growthPct = city.populationGrowthPct ?? 0.5;
          const tier = city.populationTier ?? getPopulationTier(city.population || 0);
          const isSelected = selectedCities.some(c => c.id === city.id);
          
          const GrowthIcon = growthPct > 0.5 ? TrendingUp : growthPct < -0.1 ? TrendingDown : Minus;
          
          return (
            <Card 
              key={city.id} 
              className={`cursor-pointer hover-elevate transition-all ${isSelected ? 'ring-2 ring-primary' : ''}`}
              onClick={() => onToggleSelect(city)}
              data-testid={`city-card-${city.id}`}
            >
              <CardContent className="p-3">
                <div className="flex items-start justify-between gap-2 mb-2">
                  <div className="min-w-0">
                    <div className="font-medium text-sm truncate">{city.name}</div>
                    <div className="text-xs text-muted-foreground truncate">{city.country}</div>
                  </div>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <div 
                        className="w-3 h-3 rounded-full shrink-0 cursor-help" 
                        style={{ backgroundColor: getGrowthColor(growthPct) }}
                      />
                    </TooltipTrigger>
                    <TooltipContent>
                      <p>Growth: {growthPct > 0 ? '+' : ''}{growthPct.toFixed(1)}%/yr</p>
                      <p className="text-xs text-muted-foreground">Size: {formatTier(tier)}</p>
                    </TooltipContent>
                  </Tooltip>
                </div>
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <div className="flex items-center gap-1">
                    <Users className="w-3 h-3" />
                    <span>{formatNumber(city.population || 0)}</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <GrowthIcon className="w-3 h-3" />
                    <span>{growthPct > 0 ? '+' : ''}{growthPct.toFixed(1)}%</span>
                  </div>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>
      
      {cities.length > 50 && (
        <div className="text-center text-sm text-muted-foreground mt-4">
          Showing 50 of {cities.length} cities. Use search to find specific cities.
        </div>
      )}
      
      {/* Selected Cities Bar */}
      {selectedCities.length > 0 && (
        <div className="mt-4 p-4 bg-card border rounded-lg" data-testid="selected-cities-bar">
          <div className="flex items-center justify-between flex-wrap gap-3">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-sm font-medium">Compare:</span>
              {selectedCities.map(city => (
                <Badge 
                  key={city.id} 
                  variant="secondary"
                  className="gap-1 pl-2"
                  data-testid={`selected-badge-${city.id}`}
                >
                  {city.name}
                  <button 
                    onClick={(e) => { e.stopPropagation(); onToggleSelect(city); }}
                    className="ml-1 hover:text-destructive"
                    data-testid={`remove-selected-${city.id}`}
                  >
                    <X className="w-3 h-3" />
                  </button>
                </Badge>
              ))}
              {selectedCities.length < maxSelections && (
                <span className="text-xs text-muted-foreground">
                  ({maxSelections - selectedCities.length} more available)
                </span>
              )}
            </div>
            {selectedCities.length >= 2 && (
              <Link href="/compare">
                <Button size="sm" data-testid="button-compare">
                  Compare {selectedCities.length} Cities
                </Button>
              </Link>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// GeoJSON feature interface for country polygons
interface CountryFeature {
  type: string;
  properties: {
    NAME?: string;
    name?: string;
    ADMIN?: string;
    ISO_A3?: string;
  };
  geometry: {
    type: string;
    coordinates: any;
  };
}

export default function GlobeVisualization({ 
  cities, 
  selectedCities, 
  onToggleSelect,
  maxSelections = 5,
  searchQuery = ""
}: GlobeVisualizationProps) {
  const globeRef = useRef<any>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [dimensions, setDimensions] = useState({ width: 800, height: 600 });
  const [hoveredCity, setHoveredCity] = useState<CityPoint | null>(null);
  const [tooltipPos, setTooltipPos] = useState({ x: 0, y: 0 });
  const [isInteracting, setIsInteracting] = useState(false);
  const autoRotateTimeout = useRef<NodeJS.Timeout | null>(null);
  const [webGLAvailable, setWebGLAvailable] = useState<boolean | null>(null);
  const [GlobeComponent, setGlobeComponent] = useState<any>(null);
  const [isLoadingGlobe, setIsLoadingGlobe] = useState(true);
  const [countries, setCountries] = useState<CountryFeature[]>([]);

  // Normalize search query for matching
  const normalizedQuery = searchQuery.toLowerCase().trim();
  
  // Find cities matching search query
  const matchingCityIds = useMemo(() => {
    if (!normalizedQuery) return new Set<string>();
    return new Set(
      cities
        .filter(city => 
          city.name.toLowerCase().includes(normalizedQuery) ||
          city.country.toLowerCase().includes(normalizedQuery)
        )
        .map(city => city.id)
    );
  }, [cities, normalizedQuery]);

  // Get set of selected city IDs for quick lookup
  const selectedCityIds = useMemo(() => {
    return new Set(selectedCities.map(c => c.id));
  }, [selectedCities]);

  // Convert cities to globe points (filter out cities without coordinates)
  const cityPoints: CityPoint[] = useMemo(() => {
    return cities
      .filter(city => city.latitude != null && city.longitude != null)
      .map(city => {
        const overallScore = city.metrics?.overallScore || 50;
        const growthPct = city.populationGrowthPct ?? 0.5;
        const tier = city.populationTier ?? getPopulationTier(city.population || 0);
        const isMatching = matchingCityIds.has(city.id);
        const isSelected = selectedCityIds.has(city.id);
        
        // Highlight matching/selected cities with brighter colors and larger size
        let color = getGrowthColor(growthPct);
        let size = getTierSize(tier);
        
        if (isSelected) {
          color = "#3b82f6"; // blue-500 for selected
          size = Math.max(size * 1.5, 1.0);
        } else if (isMatching) {
          color = "#f59e0b"; // amber-500 for search matches
          size = Math.max(size * 1.3, 0.8);
        }
        
        return {
          id: city.id,
          name: city.name,
          country: city.country,
          lat: city.latitude!,
          lng: city.longitude!,
          population: city.population || 0,
          populationGrowthPct: growthPct,
          populationTier: tier,
          overallScore,
          color,
          size,
          city,
          isMatching,
          isSelected
        };
      });
  }, [cities, matchingCityIds, selectedCityIds]);

  // Dynamically load react-globe.gl and check WebGL availability on mount
  useEffect(() => {
    let mounted = true;
    
    const loadGlobe = async () => {
      if (typeof window === 'undefined') {
        if (mounted) {
          setWebGLAvailable(false);
          setIsLoadingGlobe(false);
        }
        return;
      }
      
      // Check WebGL first
      if (!isWebGLAvailable()) {
        if (mounted) {
          setWebGLAvailable(false);
          setIsLoadingGlobe(false);
        }
        return;
      }
      
      try {
        const module = await import('react-globe.gl');
        if (mounted) {
          setGlobeComponent(() => module.default);
          setWebGLAvailable(true);
          setIsLoadingGlobe(false);
        }
      } catch (e) {
        console.warn('Failed to load react-globe.gl:', e);
        if (mounted) {
          setWebGLAvailable(false);
          setIsLoadingGlobe(false);
        }
      }
    };
    
    loadGlobe();
    
    return () => { mounted = false; };
  }, []);

  // Fetch countries GeoJSON for borders (using pre-converted lightweight GeoJSON)
  useEffect(() => {
    if (!webGLAvailable) return;
    
    // Use Natural Earth low-res dataset (smaller, faster loading)
    fetch('https://cdn.jsdelivr.net/npm/world-atlas@2/countries-110m.json')
      .then(res => res.json())
      .then(async worldData => {
        try {
          // Dynamically import topojson-client for conversion
          const topojson = await import('topojson-client');
          if (worldData.objects?.countries) {
            const geoData = topojson.feature(worldData, worldData.objects.countries) as any;
            setCountries(geoData.features || []);
          }
        } catch (e) {
          console.warn('TopoJSON conversion failed, using fallback:', e);
          // Fallback: try fetching pre-converted GeoJSON (cached by browser)
          fetch('https://raw.githubusercontent.com/datasets/geo-countries/master/data/countries.geojson')
            .then(res => res.json())
            .then(geoData => {
              setCountries(geoData.features || []);
            })
            .catch(err => console.warn('Failed to load country borders:', err));
        }
      })
      .catch(err => {
        console.warn('Failed to load world-atlas:', err);
      });
  }, [webGLAvailable]);

  // Handle container resize
  useEffect(() => {
    const updateDimensions = () => {
      if (containerRef.current) {
        const rect = containerRef.current.getBoundingClientRect();
        setDimensions({
          width: rect.width,
          height: Math.min(rect.width * 0.75, window.innerHeight - 200)
        });
      }
    };

    updateDimensions();
    window.addEventListener("resize", updateDimensions);
    return () => window.removeEventListener("resize", updateDimensions);
  }, []);

  // Setup auto-rotation - wait for globe to be ready
  useEffect(() => {
    const setupRotation = () => {
      if (globeRef.current) {
        const controls = globeRef.current.controls();
        if (controls) {
          controls.autoRotate = !isInteracting;
          controls.autoRotateSpeed = 0.5;
          return true;
        }
      }
      return false;
    };
    
    // Try immediately, then retry after a short delay if not ready
    if (!setupRotation()) {
      const timer = setTimeout(setupRotation, 500);
      return () => clearTimeout(timer);
    }
  }, [isInteracting]);

  // Zoom to first matching city when search changes
  useEffect(() => {
    if (!globeRef.current || !normalizedQuery || matchingCityIds.size === 0) return;
    
    // Find the first matching city point
    const firstMatch = cityPoints.find(p => p.isMatching);
    if (firstMatch) {
      // Rotate globe to show the matching city
      globeRef.current.pointOfView(
        { lat: firstMatch.lat, lng: firstMatch.lng, altitude: 1.5 },
        1000 // animation duration in ms
      );
      // Pause auto-rotation temporarily
      setIsInteracting(true);
      if (autoRotateTimeout.current) {
        clearTimeout(autoRotateTimeout.current);
      }
      autoRotateTimeout.current = setTimeout(() => {
        setIsInteracting(false);
      }, 5000);
    }
  }, [normalizedQuery, matchingCityIds.size, cityPoints]);

  // Handle interaction start/end for auto-rotation
  const handleInteractionStart = useCallback(() => {
    setIsInteracting(true);
    if (autoRotateTimeout.current) {
      clearTimeout(autoRotateTimeout.current);
    }
  }, []);

  const handleInteractionEnd = useCallback(() => {
    autoRotateTimeout.current = setTimeout(() => {
      setIsInteracting(false);
    }, 3000); // Resume rotation after 3 seconds of inactivity
  }, []);

  // Handle point hover - use stable callback
  const handlePointHover = useCallback((point: object | null, prevPoint: object | null, event: MouseEvent | undefined) => {
    if (point) {
      const cityPoint = point as CityPoint;
      setHoveredCity(cityPoint);
      if (event) {
        setTooltipPos({ x: event.clientX, y: event.clientY });
      }
    } else {
      setHoveredCity(null);
    }
  }, []);

  // Handle point click - use stable callback with direct city reference
  const handlePointClick = useCallback((point: object | null, event: MouseEvent | undefined) => {
    if (point) {
      const cityPoint = point as CityPoint;
      // Access the city object from the point data
      if (cityPoint.city) {
        onToggleSelect(cityPoint.city);
      }
    }
  }, [onToggleSelect]);

  // Check if city is selected
  const isSelected = useCallback((cityId: string) => {
    return selectedCities.some(c => c.id === cityId);
  }, [selectedCities]);

  // Format large numbers
  const formatNumber = (num: number): string => {
    if (num >= 1000000) return `${(num / 1000000).toFixed(1)}M`;
    if (num >= 1000) return `${(num / 1000).toFixed(0)}K`;
    return num.toString();
  };

  // If WebGL not available, show fallback
  if (webGLAvailable === false) {
    return (
      <CityListFallback 
        cities={cities} 
        selectedCities={selectedCities} 
        onToggleSelect={onToggleSelect}
        maxSelections={maxSelections}
      />
    );
  }

  // Still loading globe or checking WebGL availability
  if (webGLAvailable === null || isLoadingGlobe || !GlobeComponent) {
    return (
      <div className="flex items-center justify-center h-96" data-testid="globe-container">
        <div className="text-center">
          <Loader2 className="w-12 h-12 mx-auto mb-4 text-muted-foreground animate-spin" />
          <p className="text-muted-foreground">Loading 3D globe...</p>
        </div>
      </div>
    );
  }

  return (
    <div 
      ref={containerRef} 
      className="relative w-full"
      data-testid="globe-container"
    >
      {/* Selected Cities Bar - Above Globe */}
      {selectedCities.length > 0 && (
        <div className="mb-4 p-4 bg-card border rounded-lg" data-testid="selected-cities-bar">
          <div className="flex items-center justify-between flex-wrap gap-3">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-sm font-medium">Compare:</span>
              {selectedCities.map(city => (
                <Badge 
                  key={city.id} 
                  variant="secondary"
                  className="gap-1 pl-2"
                  data-testid={`selected-badge-${city.id}`}
                >
                  {city.name}
                  <button 
                    onClick={() => onToggleSelect(city)}
                    className="ml-1 hover:text-destructive"
                    data-testid={`remove-selected-${city.id}`}
                  >
                    <X className="w-3 h-3" />
                  </button>
                </Badge>
              ))}
              {selectedCities.length < maxSelections && (
                <span className="text-xs text-muted-foreground">
                  ({maxSelections - selectedCities.length} more available)
                </span>
              )}
            </div>
            {selectedCities.length >= 2 && (
              <Link href="/compare">
                <Button size="sm" data-testid="button-compare">
                  Compare {selectedCities.length} Cities
                </Button>
              </Link>
            )}
          </div>
        </div>
      )}

      {/* Globe */}
      <div 
        className="relative rounded-lg overflow-hidden bg-slate-950"
        style={{ height: dimensions.height }}
        onMouseDown={handleInteractionStart}
        onMouseUp={handleInteractionEnd}
        onTouchStart={handleInteractionStart}
        onTouchEnd={handleInteractionEnd}
      >
        <GlobeComponent
          ref={globeRef}
          width={dimensions.width}
          height={dimensions.height}
          globeImageUrl="//unpkg.com/three-globe/example/img/earth-blue-marble.jpg"
          bumpImageUrl="//unpkg.com/three-globe/example/img/earth-topology.png"
          backgroundImageUrl="//unpkg.com/three-globe/example/img/night-sky.png"
          pointsData={cityPoints}
          pointLat="lat"
          pointLng="lng"
          pointColor="color"
          pointAltitude={0.01}
          pointRadius="size"
          pointLabel={(d: any) => ""}
          onPointHover={handlePointHover as any}
          onPointClick={handlePointClick as any}
          atmosphereColor="#3a82f7"
          atmosphereAltitude={0.2}
          polygonsData={countries}
          polygonCapColor={() => "rgba(0, 0, 0, 0)"}
          polygonSideColor={() => "rgba(100, 150, 255, 0.1)"}
          polygonStrokeColor={() => "rgba(150, 200, 255, 0.6)"}
          polygonAltitude={0.002}
          polygonLabel={(d: any) => {
            const name = d.properties?.NAME || d.properties?.name || d.properties?.ADMIN || '';
            return name ? `<div class="px-2 py-1 bg-background/90 border rounded text-xs font-medium">${name}</div>` : '';
          }}
        />

        {/* Legend */}
        <div className="absolute bottom-4 left-4 p-3 bg-background/90 backdrop-blur-sm rounded-lg border shadow-lg" data-testid="globe-legend">
          <div className="text-xs font-medium mb-2">Highlights</div>
          <div className="flex gap-3 items-center text-xs mb-2">
            <div className="flex items-center gap-1">
              <div className="w-3 h-3 rounded-full bg-blue-500"></div>
              <span>Selected</span>
            </div>
            <div className="flex items-center gap-1">
              <div className="w-3 h-3 rounded-full bg-amber-500"></div>
              <span>Search Match</span>
            </div>
          </div>
          <div className="text-xs font-medium mb-1">Growth Rate</div>
          <div className="flex gap-2 items-center text-xs">
            <div className="flex items-center gap-1">
              <div className="w-3 h-3 rounded-full bg-red-500"></div>
              <span>Decline</span>
            </div>
            <div className="flex items-center gap-1">
              <div className="w-3 h-3 rounded-full bg-yellow-500"></div>
              <span>Stable</span>
            </div>
            <div className="flex items-center gap-1">
              <div className="w-3 h-3 rounded-full bg-green-500"></div>
              <span>Growth</span>
            </div>
          </div>
        </div>

        {/* City count and search info */}
        <div className="absolute top-4 left-4 px-3 py-2 bg-background/90 backdrop-blur-sm rounded-lg border shadow-lg">
          <div className="text-sm font-medium" data-testid="globe-city-count">
            {cities.length} cities worldwide
          </div>
          {normalizedQuery && matchingCityIds.size > 0 && (
            <div className="text-xs text-amber-600 mt-1">
              {matchingCityIds.size} match{matchingCityIds.size !== 1 ? 'es' : ''} for "{searchQuery}"
            </div>
          )}
        </div>

        {/* Search results panel */}
        {normalizedQuery && matchingCityIds.size > 0 && (
          <div className="absolute top-4 right-4 w-64 max-h-64 overflow-y-auto bg-background/95 backdrop-blur-sm rounded-lg border shadow-lg" data-testid="search-results-panel">
            <div className="p-2 border-b sticky top-0 bg-background/95">
              <div className="text-xs font-medium text-amber-600">Search Results</div>
            </div>
            <div className="p-1">
              {cityPoints
                .filter(p => p.isMatching)
                .slice(0, 10)
                .map(point => (
                  <button
                    key={point.id}
                    onClick={() => onToggleSelect(point.city)}
                    className="w-full text-left px-2 py-1.5 rounded text-xs hover-elevate flex items-center justify-between gap-2"
                    data-testid={`search-result-${point.id}`}
                  >
                    <div className="flex-1 min-w-0">
                      <div className="font-medium truncate">{point.name}</div>
                      <div className="text-muted-foreground truncate">{point.country}</div>
                    </div>
                    {selectedCityIds.has(point.id) ? (
                      <Badge variant="default" className="text-xs shrink-0">Selected</Badge>
                    ) : selectedCities.length < maxSelections ? (
                      <Badge variant="outline" className="text-xs shrink-0">+ Add</Badge>
                    ) : null}
                  </button>
                ))}
              {matchingCityIds.size > 10 && (
                <div className="text-xs text-muted-foreground text-center py-1">
                  +{matchingCityIds.size - 10} more
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Hover Tooltip */}
      {hoveredCity && (
        <div 
          className="fixed z-50 pointer-events-none"
          style={{ 
            left: tooltipPos.x + 15, 
            top: tooltipPos.y - 10,
            maxWidth: 280
          }}
        >
          <Card className="shadow-xl border-2" data-testid={`tooltip-city-${hoveredCity.id}`}>
            <CardContent className="p-3">
              <div className="flex items-start justify-between gap-2 mb-2">
                <div>
                  <div className="font-semibold text-sm">{hoveredCity.name}</div>
                  <div className="text-xs text-muted-foreground flex items-center gap-1">
                    <MapPin className="w-3 h-3" />
                    {hoveredCity.country}
                  </div>
                </div>
                <Badge 
                  variant="outline" 
                  className="text-xs"
                  style={{ 
                    borderColor: hoveredCity.color,
                    color: hoveredCity.color
                  }}
                >
                  {hoveredCity.populationGrowthPct > 0 ? '+' : ''}{hoveredCity.populationGrowthPct.toFixed(1)}%
                </Badge>
              </div>
              
              {/* Population Stats */}
              <div className="grid grid-cols-2 gap-2 text-xs mt-2 pt-2 border-t">
                <div className="flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5 text-muted-foreground" />
                  <div>
                    <div className="text-muted-foreground">Population</div>
                    <div className="font-medium">{formatNumber(hoveredCity.population)}</div>
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  {hoveredCity.populationGrowthPct > 0.5 ? (
                    <TrendingUp className="w-3.5 h-3.5 text-green-500" />
                  ) : hoveredCity.populationGrowthPct < -0.1 ? (
                    <TrendingDown className="w-3.5 h-3.5 text-red-500" />
                  ) : (
                    <Minus className="w-3.5 h-3.5 text-yellow-500" />
                  )}
                  <div>
                    <div className="text-muted-foreground">City Tier</div>
                    <div className="font-medium">{formatTier(hoveredCity.populationTier)}</div>
                  </div>
                </div>
              </div>

              <div className="text-xs text-muted-foreground mt-2 pt-2 border-t">
                Click to {isSelected(hoveredCity.id) ? "remove from" : "add to"} comparison
              </div>
            </CardContent>
          </Card>
        </div>
      )}

    </div>
  );
}
