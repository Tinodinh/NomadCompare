import RadarChart from '../RadarChart';

export default function RadarChartExample() {
  const mockMetrics = {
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
  };

  return (
    <div className="p-4">
      <RadarChart metrics={mockMetrics} cityName="San Francisco" size="md" />
    </div>
  );
}
