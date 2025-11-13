import CostComparisonTable from '../CostComparisonTable';

export default function CostComparisonTableExample() {
  const mockCities = [
    {
      id: '1',
      name: 'San Francisco',
      country: 'United States',
      population: 873965,
      latitude: 37.7749,
      longitude: -122.4194,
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
  ];

  return (
    <div className="p-4">
      <CostComparisonTable cities={mockCities} />
    </div>
  );
}
