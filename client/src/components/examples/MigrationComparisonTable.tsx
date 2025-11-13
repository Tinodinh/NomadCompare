import MigrationComparisonTable from '../MigrationComparisonTable';

export default function MigrationComparisonTableExample() {
  const mockCities = [
    {
      id: '1',
      name: 'Austin',
      country: 'United States',
      population: 961855,
      latitude: 30.2672,
      longitude: -97.7431,
      lastUpdated: new Date(),
      metrics: null,
    },
    {
      id: '2',
      name: 'Tokyo',
      country: 'Japan',
      population: 13960000,
      latitude: 35.6762,
      longitude: 139.6503,
      lastUpdated: new Date(),
      metrics: null,
    },
    {
      id: '4',
      name: 'Singapore',
      country: 'Singapore',
      population: 5686000,
      latitude: 1.3521,
      longitude: 103.8198,
      lastUpdated: new Date(),
      metrics: null,
    },
  ];

  return (
    <div className="p-4">
      <MigrationComparisonTable cities={mockCities} />
    </div>
  );
}
