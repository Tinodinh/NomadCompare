import PopulationGrowthChart from '../PopulationGrowthChart';

export default function PopulationGrowthChartExample() {
  const mockData = [
    { year: 2019, population: 850000 },
    { year: 2020, population: 855000 },
    { year: 2021, population: 862000 },
    { year: 2022, population: 868000 },
    { year: 2023, population: 874000 },
  ];

  return (
    <div className="p-4 max-w-2xl">
      <PopulationGrowthChart cityName="San Francisco" data={mockData} />
    </div>
  );
}
