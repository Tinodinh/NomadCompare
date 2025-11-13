import VisitorStatistics from '../VisitorStatistics';

export default function VisitorStatisticsExample() {
  const mockBreakdown = {
    tourists: 15000000,
    digitalNomads: 8500000,
    retirees: 2000000,
    longTermVisitors: 3500000,
    other: 1000000,
  };

  return (
    <div className="p-4 max-w-lg">
      <VisitorStatistics 
        cityName="Lisbon"
        annualVisitors={30000000}
        residentPopulation={505000}
        breakdown={mockBreakdown}
      />
    </div>
  );
}
