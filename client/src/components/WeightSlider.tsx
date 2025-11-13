import { Slider } from "@/components/ui/slider";
import { Label } from "@/components/ui/label";

interface WeightSliderProps {
  category: string;
  weight: number;
  onChange: (value: number) => void;
  disabled?: boolean;
}

export default function WeightSlider({ category, weight, onChange, disabled = false }: WeightSliderProps) {
  const percentage = Math.round(weight * 100);

  return (
    <div className="space-y-2" data-testid={`slider-${category.toLowerCase()}`}>
      <div className="flex justify-between items-center">
        <Label className="text-sm font-medium">{category}</Label>
        <span className="text-sm font-semibold text-muted-foreground min-w-[3rem] text-right">
          {percentage}%
        </span>
      </div>
      <Slider
        value={[percentage]}
        onValueChange={(values) => onChange(values[0] / 100)}
        max={100}
        step={1}
        disabled={disabled}
        className="cursor-pointer"
      />
    </div>
  );
}
