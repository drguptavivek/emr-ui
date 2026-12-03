/**
 * ArrowUp / ArrowDown on a typed date or time field steps the segment under the caret, like the native
 * `<input type="date|time">` spin segments: each segment wraps inside its own range without carrying into the
 * next (day 31 → 1, minute 59 → 00), the year clamps to 1–9999, and AM/PM toggles. Works on display text only, so every
 * renderer feeds the result through its normal typed-input path (parse, bounds, valueChange).
 *
 * `emr-ui` keeps a copy in `emr-inputs.logic.ts` (type-only controller imports); `emr-date-input.logic.spec.ts`
 * holds the two equal.
 */
export type EmrTemporalStepPattern =
  | 'dd-mm-yyyy' | 'dd/mm/yyyy' | 'mm-dd-yyyy' | 'mm/dd/yyyy' | 'yyyy-mm-dd' | 'mm-yyyy' | 'yyyy-mm' | 'yyyy'
  | 'time' | 'time-seconds';

export interface EmrTemporalStep {
  readonly text: string;
  /** Selection to restore so repeated presses keep stepping the same segment. */
  readonly start: number;
  readonly end: number;
}

type Field = 'd' | 'm' | 'y' | 'h' | 'n' | 's';

export function stepTemporalText(
  text: string,
  caret: number,
  delta: 1 | -1,
  pattern: EmrTemporalStepPattern,
  hourCycle: '12' | '24' = '24',
): EmrTemporalStep | null {
  const runs = [...text.matchAll(/\d+/g)].map(m => ({ start: m.index!, end: m.index! + m[0].length, digits: m[0] }));
  if (!runs.length) return null;
  const isTime = pattern === 'time' || pattern === 'time-seconds';
  const fields: Field[] = isTime ? ['h', 'n', 's'] : (pattern.match(/[dmy]/g)!.filter((c, i, a) => a.indexOf(c) === i) as Field[]);

  const meridiem = isTime && hourCycle === '12' ? /\b(AM|PM)\b/i.exec(text) : null;
  if (meridiem && caret >= meridiem.index) {
    const next = meridiem[1].toUpperCase() === 'AM' ? 'PM' : 'AM';
    return { text: text.slice(0, meridiem.index) + next + text.slice(meridiem.index + 2), start: meridiem.index, end: meridiem.index + 2 };
  }

  // The run holding the caret; a caret on a separator belongs to the run before it.
  let index = runs.findIndex(run => caret >= run.start && caret <= run.end);
  if (index < 0) index = Math.max(0, runs.filter(run => run.end <= caret).length - 1);
  if (index >= fields.length) return null;
  const run = runs[index]!;
  const field = fields[index]!;
  const value = Number(run.digits);
  const at = (f: Field) => { const i = fields.indexOf(f); return i >= 0 && runs[i] ? Number(runs[i]!.digits) : undefined; };

  let next: number;
  if (field === 'y') {
    next = Math.min(9999, Math.max(1, value + delta));
  } else {
    const [lo, hi] = field === 'd'
      ? [1, daysIn(at('m'), at('y'))]
      : field === 'm' ? [1, 12]
      : field === 'h' ? (hourCycle === '12' ? [1, 12] : [0, 23])
      : [0, 59];
    // An out-of-range half-typed value (day 45) steps from the nearest edge.
    const from = Math.min(hi, Math.max(lo, value));
    next = value < lo || value > hi ? from : from + delta > hi ? lo : from + delta < lo ? hi : from + delta;
  }
  const width = field === 'y' ? 4 : 2;
  const digits = String(next).padStart(width, '0');
  return { text: text.slice(0, run.start) + digits + text.slice(run.end), start: run.start, end: run.start + digits.length };
}

function daysIn(month?: number, year?: number): number {
  if (!month || month < 1 || month > 12) return 31;
  return new Date(Date.UTC(year && year > 0 ? year : 2000, month, 0)).getUTCDate();
}
