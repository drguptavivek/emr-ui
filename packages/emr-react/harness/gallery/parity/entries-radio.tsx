'use client';

import { EmrRadio } from '../../../src';
import { LitElementHost } from './lit-element-host';
import { defineParityEntry } from './types';

export const PARITY_ENTRIES_RADIO = [
  defineParityEntry<{ checked: boolean; readOnly: boolean; disabled: boolean }>({
    selector: 'emr-radio',
    createInitialState: () => ({ checked: false, readOnly: false, disabled: false }),
    renderReact: ({ state, readOnly, update }) => (
      <EmrRadio
        controlId="parity-radio-react"
        value="urgent"
        label="Urgent"
        checked={state.checked}
        disabled={state.disabled}
        readOnly={readOnly || state.readOnly}
        onCheckedChange={(checked) => update('react', 'checkedChange', checked, (previous) => ({ ...previous, checked }))}
      />
    ),
    renderLit: ({ state, readOnly, update }) => (
      <LitElementHost
        tag="emr-radio"
        props={{
          controlId: 'parity-radio-lit',
          value: 'urgent',
          label: 'Urgent',
          checked: state.checked,
          disabled: state.disabled,
          readOnly: readOnly || state.readOnly,
        }}
        events={{
          checkedChange: (checked) => update('lit', 'checkedChange', checked, (previous) => ({
            ...previous,
            checked: Boolean(checked),
          })),
        }}
      />
    ),
  }),
];
