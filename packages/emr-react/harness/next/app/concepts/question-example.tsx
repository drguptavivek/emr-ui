'use client';

import { useState } from 'react';
import { EmrFieldFrame, EmrSelect } from '../../../../src';

const positions = [
  { value: 'seated', label: 'Seated' },
  { value: 'standing', label: 'Standing' },
  { value: 'lying', label: 'Lying down' },
];

export default function QuestionExample() {
  const [position, setPosition] = useState<string | null>(null);
  const label = 'Patient position';
  const controlId = 'concept-position';

  return (
    <EmrFieldFrame
      controlId={controlId}
      label={label}
      required
      hint="Choose the position used for this reading."
      note="Record a separate reading for each position."
      help="For example, if the patient was sitting in a chair during measurement, choose Seated."
    >
      <EmrSelect
        controlId={controlId}
        label={label}
        labelHidden
        options={positions}
        value={position}
        ariaDescribedBy={`${controlId}-hint ${controlId}-note`}
        onValueChange={setPosition}
      />
    </EmrFieldFrame>
  );
}
