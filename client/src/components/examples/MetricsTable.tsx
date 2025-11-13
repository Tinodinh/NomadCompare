import MetricsTable from '../MetricsTable';

export default function MetricsTableExample() {
  const mockMetrics = [
    {
      id: '1',
      cityId: '1',
      metricName: 'Median Income',
      metricValue: 85000,
      metricUnit: 'USD',
      category: 'economic',
      source: 'Census Bureau',
      lastUpdated: new Date(),
    },
    {
      id: '2',
      cityId: '1',
      metricName: 'Unemployment Rate',
      metricValue: 3.2,
      metricUnit: '%',
      category: 'economic',
      source: 'BLS',
      lastUpdated: new Date(),
    },
    {
      id: '3',
      cityId: '1',
      metricName: 'Crime Rate',
      metricValue: 24.5,
      metricUnit: 'per 100k',
      category: 'safety',
      source: 'FBI',
      lastUpdated: new Date(),
    },
  ];

  return (
    <div className="p-4 max-w-2xl">
      <MetricsTable metrics={mockMetrics} />
    </div>
  );
}
