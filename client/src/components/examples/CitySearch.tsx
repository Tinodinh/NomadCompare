import CitySearch from '../CitySearch';

export default function CitySearchExample() {
  return (
    <div className="p-4">
      <CitySearch 
        onSearch={(query) => console.log('Searching for:', query)}
      />
    </div>
  );
}
