import WeightSlider from '../WeightSlider';
import { useState } from 'react';

export default function WeightSliderExample() {
  const [weight, setWeight] = useState(0.25);

  return (
    <div className="max-w-md p-4 space-y-4">
      <WeightSlider 
        category="Economic" 
        weight={weight} 
        onChange={(val) => {
          setWeight(val);
          console.log('Weight changed:', val);
        }}
      />
    </div>
  );
}
