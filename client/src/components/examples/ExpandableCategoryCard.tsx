import ExpandableCategoryCard from '../ExpandableCategoryCard';

export default function ExpandableCategoryCardExample() {
  const mockMetrics = [
    {
      id: '1',
      cityId: '1',
      metricName: 'Violent Crime Rate',
      metricValue: 715,
      metricUnit: 'per 100k',
      category: 'safety',
      source: 'FBI UCR',
      lastUpdated: new Date(),
    },
    {
      id: '2',
      cityId: '1',
      metricName: 'Property Crime Rate',
      metricValue: 4250,
      metricUnit: 'per 100k',
      category: 'safety',
      source: 'FBI UCR',
      lastUpdated: new Date(),
    },
    {
      id: '3',
      cityId: '1',
      metricName: 'Police Officers',
      metricValue: 285,
      metricUnit: 'per 100k',
      category: 'safety',
      source: 'Local Police Dept',
      lastUpdated: new Date(),
    },
  ];

  return (
    <div className="p-4 max-w-2xl space-y-4">
      <ExpandableCategoryCard
        categoryName="Safety"
        score={72}
        metrics={mockMetrics}
      />
      
      <ExpandableCategoryCard
        categoryName="Economic"
        score={85}
        metrics={[
          {
            id: '4',
            cityId: '1',
            metricName: 'Median Household Income',
            metricValue: 112449,
            metricUnit: 'USD',
            category: 'economic',
            source: 'US Census Bureau',
            lastUpdated: new Date(),
          },
          {
            id: '5',
            cityId: '1',
            metricName: 'Unemployment Rate',
            metricValue: 3.8,
            metricUnit: '%',
            category: 'economic',
            source: 'BLS',
            lastUpdated: new Date(),
          },
        ]}
      />
    </div>
  );
}
