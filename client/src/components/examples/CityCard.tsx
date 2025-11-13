import CityCard from '../CityCard';
import { useState } from 'react';

export default function CityCardExample() {
  const [selected, setSelected] = useState(false);
  
  const mockCity = {
    id: '1',
    name: 'San Francisco',
    country: 'United States',
    population: 873965,
    latitude: 37.7749,
    longitude: -122.4194,
    lastUpdated: new Date(),
    metrics: {
      id: '1',
      cityId: '1',
      economicScore: 85,
      housingScore: 45,
      healthScore: 78,
      safetyScore: 62,
      educationScore: 88,
      transportationScore: 72,
      environmentScore: 68,
      cultureScore: 92,
      governanceScore: 75,
      infrastructureScore: 80,
      overallScore: 74.5,
      lastUpdated: new Date(),
    },
  };

  return (
    <div className="max-w-sm p-4">
      <CityCard 
        city={mockCity} 
        isSelected={selected}
        onToggleSelect={() => {
          setSelected(!selected);
          console.log('City selection toggled');
        }}
      />
    </div>
  );
}
