import WeightPanel from '../WeightPanel';
import { useState } from 'react';
import { DEFAULT_WEIGHTS } from '@shared/schema';

export default function WeightPanelExample() {
  const [weights, setWeights] = useState<Record<string, number>>(DEFAULT_WEIGHTS);

  return (
    <div className="p-4 max-w-md">
      <WeightPanel 
        weights={weights}
        onChange={(newWeights) => {
          setWeights(newWeights);
          console.log('Weights updated:', newWeights);
        }}
        onApply={() => console.log('Apply weights clicked')}
      />
    </div>
  );
}
