import { Input } from "@/components/ui/input";
import { Search } from "lucide-react";
import { useState } from "react";

interface CitySearchProps {
  onSearch: (query: string) => void;
  placeholder?: string;
}

export default function CitySearch({ 
  onSearch, 
  placeholder = "Search cities..." 
}: CitySearchProps) {
  const [query, setQuery] = useState("");

  const handleChange = (value: string) => {
    setQuery(value);
    onSearch(value);
  };

  return (
    <div className="relative w-full max-w-2xl mx-auto" data-testid="city-search">
      <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-muted-foreground" />
      <Input
        type="search"
        placeholder={placeholder}
        value={query}
        onChange={(e) => handleChange(e.target.value)}
        className="pl-10"
        data-testid="input-search-cities"
      />
    </div>
  );
}
