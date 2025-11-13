import VisitorComparisonTable from '../VisitorComparisonTable';

export default function VisitorComparisonTableExample() {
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
      <VisitorComparisonTable cities={mockCities} />
    </div>
  );
}
