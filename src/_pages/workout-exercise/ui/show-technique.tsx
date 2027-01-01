import { useState } from 'react';

import type { WorkoutExercise } from '@/entities/workout';
import { Button } from '@/shared/ui';

import { TechniquePanel } from './technique-panel';

type ShowTechniqueProps = {
  exercise: WorkoutExercise;
  pressButton: (action: () => void) => void;
};

export function ShowTechnique({ exercise, pressButton }: ShowTechniqueProps) {
  const [isPanelOpen, setIsPanelOpen] = useState(false);

  return (
    <>
      <Button
        label="Técnica"
        icon="info"
        variant="compactSecondary"
        onPress={() => pressButton(() => setIsPanelOpen(true))}
      />
      {isPanelOpen && <TechniquePanel exercise={exercise} onClose={() => setIsPanelOpen(false)} />}
    </>
  );
}
