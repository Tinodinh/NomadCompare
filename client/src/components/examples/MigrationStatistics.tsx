import MigrationStatistics from '../MigrationStatistics';

export default function MigrationStatisticsExample() {
  const mockData = [
    { year: 2019, immigration: 45000, emigration: 38000, netMigration: 7000 },
    { year: 2020, immigration: 42000, emigration: 35000, netMigration: 7000 },
    { year: 2021, immigration: 48000, emigration: 32000, netMigration: 16000 },
    { year: 2022, immigration: 52000, emigration: 30000, netMigration: 22000 },
    { year: 2023, immigration: 55000, emigration: 28000, netMigration: 27000 },
  ];

  return (
    <div className="p-4 max-w-lg">
      <MigrationStatistics 
        cityName="Austin"
        country="United States"
        data={mockData}
      />
    </div>
  );
}
