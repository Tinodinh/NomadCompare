import ComparisonCard from '../ComparisonCard';

export default function ComparisonCardExample() {
  const mockCity = {
    id: '1',
    name: 'Tokyo',
    country: 'Japan',
    population: 13960000,
    latitude: 35.6762,
    longitude: 139.6503,
    lastUpdated: new Date(),
    metrics: {
      id: '1',
      cityId: '1',
      economicScore: 88,
      housingScore: 52,
      healthScore: 92,
      safetyScore: 95,
      educationScore: 90,
      transportationScore: 96,
      environmentScore: 65,
      cultureScore: 85,
      governanceScore: 82,
      infrastructureScore: 94,
      overallScore: 83.9,
      lastUpdated: new Date(),
    },
  };

  return (
    <div className="max-w-md p-4">
      <ComparisonCard 
        city={mockCity} 
        onRemove={() => console.log('Remove city')}
      />
    </div>
  );
}
