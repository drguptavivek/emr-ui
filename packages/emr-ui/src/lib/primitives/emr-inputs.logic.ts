/**
 * Pure mechanical helpers for L1 primitive inputs.
 * Zero runtime imports from @drguptavivek/emr-controller so SSR bundles remain 100% type-only.
 */

const pad2 = (n: number): string => String(n).padStart(2, '0');
const pad4 = (n: number): string => String(n).padStart(4, '0');

/**
 * Normalizes an empty string to `null` so "not entered" is never conflated with `""`.
 */
export function emptyToNull(raw: string | null | undefined): string | null {
  if (raw === null || raw === undefined || raw === '') return null;
  return raw;
}

/**
 * Normalizes either a UTC/offset ISO-8601 instant (`'2026-10-14T09:30:00Z'`) or a
 * zone-less local datetime string (`'2026-10-14T15:00'`) into the local wall-clock
 * `'YYYY-MM-DDTHH:mm'` (or `'YYYY-MM-DDTHH:mm:ss'`) string expected by native
 * `datetime-local` controls. Never shifts UTC by stripping `'Z'`.
 */
export function toLocalDateTimeInputValue(
  value: string | null | undefined,
  precision: 'minute' | 'second' = 'minute',
): string {
  if (!value) return '';
  const trimmed = value.trim();
  if (!trimmed) return '';
  const zoned = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(trimmed);
  if (!zoned) {
    const m = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?/.exec(trimmed);
    if (!m) return '';
    return precision === 'second'
      ? `${m[1]}T${m[2]}:${m[3]}:${m[4] ?? '00'}`
      : `${m[1]}T${m[2]}:${m[3]}`;
  }
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return '';
  const datePart = `${pad4(parsed.getFullYear())}-${pad2(parsed.getMonth() + 1)}-${pad2(parsed.getDate())}`;
  const hm = `${pad2(parsed.getHours())}:${pad2(parsed.getMinutes())}`;
  return precision === 'second'
    ? `${datePart}T${hm}:${pad2(parsed.getSeconds())}`
    : `${datePart}T${hm}`;
}

/**
 * Converts a local wall-clock datetime (`'YYYY-MM-DDTHH:mm'` or `'YYYY-MM-DDTHH:mm:ss'`)
 * into the canonical UTC ISO-8601 wire string (`'YYYY-MM-DDTHH:mm:ssZ'`), or `null` when empty/invalid.
 */
export function localDateTimeToUtcIso(localValue: string | null | undefined): string | null {
  if (!localValue) return null;
  const trimmed = localValue.trim();
  if (!trimmed) return null;
  if (/(?:Z|[+-]\d{2}:?\d{2})$/i.test(trimmed)) {
    const d = new Date(trimmed);
    return Number.isNaN(d.getTime()) ? null : d.toISOString().replace(/\.\d{3}Z$/, 'Z');
  }
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?/.exec(trimmed);
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  const hour = Number(m[4]);
  const minute = Number(m[5]);
  const second = Number(m[6] ?? '0');
  const instant = new Date(year, month - 1, day, hour, minute, second);
  if (Number.isNaN(instant.getTime())) return null;
  return instant.toISOString().replace(/\.\d{3}Z$/, 'Z');
}

/**
 * Formats an emitted `datetime-local` value according to `wireFormat` and `precision`.
 */
export function formatDateTimeEmission(
  rawLocalValue: string | null | undefined,
  wireFormat: 'utc' | 'local' = 'utc',
  precision: 'minute' | 'second' = 'minute',
): string | null {
  if (!rawLocalValue) return null;
  const trimmed = rawLocalValue.trim();
  if (!trimmed) return null;
  if (wireFormat === 'utc') {
    return localDateTimeToUtcIso(trimmed);
  }
  const normalized = toLocalDateTimeInputValue(trimmed, precision);
  return normalized || null;
}

/**
 * Projects an ISO partial/full date (`'YYYY-MM-DD'`, `'YYYY-MM'`, `'YYYY'`) into the native input's value.
 */
export function toDateInputDomValue(
  value: string | null | undefined,
  precision: 'day' | 'month' | 'year' = 'day',
): string {
  if (!value) return '';
  const trimmed = value.trim();
  if (!trimmed) return '';
  if (precision === 'year') {
    const m = /^(\d{4})/.exec(trimmed);
    return m ? m[1] : '';
  }
  if (precision === 'month') {
    const m = /^(\d{4}-\d{2})/.exec(trimmed);
    return m ? m[1] : '';
  }
  const m = /^(\d{4}-\d{2}-\d{2})/.exec(trimmed);
  return m ? m[1] : '';
}

/**
 * Parses a raw DOM value from a date/month/year input into `'YYYY-MM-DD'`, `'YYYY-MM'`, `'YYYY'`,
 * `null` (when cleared), or `undefined` (when mid-typing an incomplete year draft).
 */
export function parseDateInputDomValue(
  raw: string,
  precision: 'day' | 'month' | 'year' = 'day',
): string | null | undefined {
  const trimmed = raw.trim();
  if (trimmed === '') return null;
  if (precision === 'year') {
    if (!/^\d{4}$/.test(trimmed)) return undefined;
    const year = Number(trimmed);
    if (year < 1 || year > 9999) return undefined;
    return pad4(year);
  }
  if (precision === 'month') {
    return /^\d{4}-\d{2}$/.test(trimmed) ? trimmed : undefined;
  }
  return /^\d{4}-\d{2}-\d{2}$/.test(trimmed) ? trimmed : undefined;
}

/**
 * Projects a date `min`/`max` constraint to match the active `precision`.
 */
export function toDateBoundDomValue(
  bound: string | null | undefined,
  precision: 'day' | 'month' | 'year' = 'day',
): string | null {
  const formatted = toDateInputDomValue(bound, precision);
  return formatted || null;
}

export interface StepNumberOptions {
  readonly step?: number;
  readonly min?: number;
  readonly max?: number;
  readonly mode?: 'decimal' | 'integer';
  readonly precision?: number;
}

export function resolveQuantityStep(options: {
  readonly mode?: 'decimal' | 'integer';
  readonly precision?: number;
  readonly step?: number;
} = {}): number {
  const { mode = 'decimal', precision, step } = options;
  if (typeof step === 'number' && Number.isFinite(step) && step > 0) {
    return mode === 'integer' ? Math.max(1, Math.round(step)) : step;
  }
  if (mode === 'integer' || precision === 0) return 1;
  if (typeof precision === 'number' && Number.isFinite(precision) && precision > 0) {
    return Number((10 ** -Math.min(10, Math.floor(precision))).toFixed(Math.min(10, Math.floor(precision))));
  }
  return 1;
}

export function sanitizeQuantityText(
  raw: string,
  mode: 'decimal' | 'integer',
  options?: { readonly allowNegative?: boolean },
): string {
  const allowNegative = options?.allowNegative ?? true;
  const noSpaces = raw.replace(/[\s\u00A0\u202F]+/g, '');
  const normalized =
    mode === 'decimal' && !noSpaces.includes('.') && noSpaces.includes(',')
      ? noSpaces.replace(',', '.')
      : noSpaces;
  let out = '';
  let seenDot = false;
  for (let i = 0; i < normalized.length; i += 1) {
    const ch = normalized[i];
    if (ch >= '0' && ch <= '9') {
      out += ch;
    } else if (ch === '-' && allowNegative && out.length === 0) {
      out += ch;
    } else if (ch === '.' && mode === 'decimal' && !seenDot) {
      out += ch;
      seenDot = true;
    }
  }
  return out;
}

export function parseQuantityDraft(
  raw: string,
  mode: 'decimal' | 'integer',
  options?: { readonly allowNegative?: boolean },
): number | null | 'incomplete' {
  const clean = sanitizeQuantityText(raw.trim(), mode, options);
  if (clean === '') return null;
  if (clean === '-' || clean === '.' || clean === '-.') return 'incomplete';
  if (mode === 'decimal' && clean.endsWith('.')) return 'incomplete';
  const n = Number(clean);
  if (!Number.isFinite(n)) return 'incomplete';
  return mode === 'integer' ? Math.trunc(n) : n;
}

/**
 * Computes the next stepped numeric value with floating-point drift protection and min/max clamping.
 */
export function stepNumberValue(
  current: number | null | undefined,
  direction: -1 | 1,
  options: StepNumberOptions = {},
): number {
  const isInteger = options.mode === 'integer' || options.precision === 0;
  const effectiveStep = resolveQuantityStep(options);
  const base =
    current !== null && current !== undefined && Number.isFinite(current)
      ? current
      : direction > 0
        ? (options.min ?? 0) - effectiveStep
        : (options.max ?? 0) + effectiveStep;

  const stepDecimals = (() => {
    if (options.precision !== undefined && options.precision >= 0) return options.precision;
    const text = String(effectiveStep);
    const dot = text.indexOf('.');
    return dot >= 0 ? Math.min(6, text.length - dot - 1) : 0;
  })();

  let next = Number((base + direction * effectiveStep).toFixed(Math.max(stepDecimals, 4)));
  if (isInteger) {
    next = Math.round(next);
  } else if (options.precision !== undefined && options.precision >= 0) {
    next = Number(next.toFixed(options.precision));
  } else {
    next = Number(next.toFixed(Math.max(stepDecimals, 4)));
  }

  if (options.min !== undefined && next < options.min) next = options.min;
  if (options.max !== undefined && next > options.max) next = options.max;
  return Object.is(next, -0) ? 0 : next;
}

// Number Input policy: mirror of the controller helpers of the same name (parity asserted in emr-number-input.logic.spec.ts).
// Accepted value = the host's number; draft = on-screen text; only a complete in-range number (or empty) commits.
export type EmrNumberInputEditKind = 'locked' | 'draft' | 'commit';

/** `commit` carries `next` (null = cleared). `locked` and `draft` never emit; `restore` is what the control shows if the host keeps its value. */
export interface EmrNumberInputEdit {
  readonly kind: EmrNumberInputEditKind;
  readonly next: number | null;
  readonly restore: string;
}

export interface EmrNumberInputBounds {
  readonly mode?: 'decimal' | 'integer';
  readonly min?: number;
  readonly max?: number;
}

const finiteBound = (n: number | undefined): n is number => typeof n === 'number' && Number.isFinite(n);

/** Accepted value as on-screen text: `null` is empty, never `0`. */
export function formatNumberInputText(value: number | null | undefined): string {
  return typeof value === 'number' && Number.isFinite(value) ? String(value) : '';
}

/**
 * Gates one typed or pasted edit. Locked (`readOnly` or `disabled`) never emits. Empty commits `null`.
 * Half-typed (`-`, `1.`), non-numeric, fractional-in-integer-mode and out-of-range text stay a draft: the host is
 * never asked to accept it. A lone comma is read as the decimal point; spaces are ignored.
 */
export function resolveNumberInputEdit(
  params: EmrNumberInputBounds & {
    readonly locked: boolean;
    readonly accepted: number | null | undefined;
    readonly proposed: string;
  },
): EmrNumberInputEdit {
  const restore = formatNumberInputText(params.accepted);
  const accepted = params.accepted ?? null;
  if (params.locked) return { kind: 'locked', next: accepted, restore };
  const draft = { kind: 'draft', next: accepted, restore } as const;
  const noSpaces = params.proposed.replace(/[\s\u00A0\u202F]+/g, '');
  if (noSpaces === '') return { kind: 'commit', next: null, restore };
  const text = !noSpaces.includes('.') ? noSpaces.replace(',', '.') : noSpaces;
  const pattern = params.mode === 'integer' ? /^-?\d+$/ : /^-?(\d+(\.\d+)?|\.\d+)$/;
  if (!pattern.test(text)) return draft;
  const n = Number(text);
  if (!Number.isFinite(n)) return draft;
  if ((finiteBound(params.min) && n < params.min) || (finiteBound(params.max) && n > params.max)) return draft;
  return { kind: 'commit', next: Object.is(n, -0) ? 0 : n, restore };
}

const decimalsOf = (n: number): number => {
  const text = String(n);
  const dot = text.indexOf('.');
  return dot >= 0 && !/e/i.test(text) ? text.length - dot - 1 : 0;
};

/**
 * Next value for one step (button, ArrowUp/ArrowDown, wheel). Default step is 1 in both modes; integer mode
 * rounds the step to a whole number. An empty field steps from 0. The result is rounded to the finer of the value and
 * step decimals (no float drift) and clamped into `[min, max]`, so a step never leaves the range.
 */
export function stepNumberInputValue(
  params: EmrNumberInputBounds & {
    readonly current: number | null | undefined;
    readonly direction: -1 | 1;
    readonly step?: number;
  },
): number {
  const mode = params.mode ?? 'decimal';
  const step = resolveQuantityStep({ mode, step: params.step });
  const base = typeof params.current === 'number' && Number.isFinite(params.current) ? params.current : 0;
  const decimals = Math.min(10, Math.max(decimalsOf(base), decimalsOf(step)));
  // A fractional value in integer mode moves to the adjacent whole number rather than past it.
  let next =
    mode === 'integer' && !Number.isInteger(base)
      ? params.direction > 0 ? Math.ceil(base) : Math.floor(base)
      : Number((base + params.direction * step).toFixed(decimals));
  if (finiteBound(params.min) && next < params.min) next = params.min;
  if (finiteBound(params.max) && next > params.max) next = params.max;
  return Object.is(next, -0) ? 0 : next;
}

/** Whether a stepper button should be enabled: not locked and the step would change the value. */
export function canStepNumberInput(
  params: EmrNumberInputBounds & {
    readonly locked: boolean;
    readonly current: number | null | undefined;
    readonly direction: -1 | 1;
    readonly step?: number;
  },
): boolean {
  return !params.locked && stepNumberInputValue(params) !== (params.current ?? null);
}

// Paired Input policy: mirror of the controller helpers of the same name (parity asserted in emr-paired-input.logic.spec.ts).
export type EmrPairedSideType = 'text' | 'integer' | 'decimal' | 'select';

export interface EmrPairedSideEdit {
  readonly kind: EmrNumberInputEditKind;
  readonly next: string | null;
  readonly restore: string;
}

/** One typed edit of a text, integer or decimal side: numeric sides draft until complete and in range; locked never emits. */
export function resolvePairedSideEdit(params: {
  readonly locked: boolean;
  readonly accepted: string | null | undefined;
  readonly proposed: string;
  readonly type: EmrPairedSideType;
  readonly min?: number;
  readonly max?: number;
}): EmrPairedSideEdit {
  const accepted = params.accepted ?? null;
  const restore = accepted ?? '';
  if (params.locked) return { kind: 'locked', next: accepted, restore };
  if (params.type === 'integer' || params.type === 'decimal') {
    const edit = resolveNumberInputEdit({
      locked: false,
      accepted: null,
      proposed: params.proposed,
      mode: params.type,
      min: params.min,
      max: params.max,
    });
    if (edit.kind !== 'commit') return { kind: 'draft', next: accepted, restore };
    return { kind: 'commit', next: edit.next === null ? null : formatNumberInputText(edit.next), restore };
  }
  return { kind: 'commit', next: params.proposed.trim() === '' ? null : params.proposed, restore };
}

/** Options for one select side. An explicit side list wins even when empty; only an unset side list inherits the common one. */
export function resolvePairedSideOptions<T>(side: readonly T[] | undefined, common: readonly T[] | undefined): readonly T[] {
  return side ?? common ?? [];
}

/**
 * Mechanically derives up to 2 uppercase initials from a display name when explicit `initials` are omitted.
 */
export function deriveAvatarInitials(name: string, explicitInitials?: string): string {
  if (explicitInitials && explicitInitials.trim()) {
    return explicitInitials.trim().slice(0, 3).toUpperCase();
  }
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ''}${parts[parts.length - 1][0] ?? ''}`.toUpperCase();
}

export function sanitizeTimeText(raw: string, hourCycle: '24' | '12' = '24'): string {
  return hourCycle === '12' ? raw.replace(/[^\d:. aApPmM]/g, '') : raw.replace(/[^\d:. ]/g, '');
}

export function parseTimeText(
  raw: string,
  options: { readonly precision?: 'minute' | 'second'; readonly hourCycle?: '24' | '12' } = {},
): { readonly kind: 'empty' } | { readonly kind: 'valid'; readonly value: string } | { readonly kind: 'draft' } {
  const { precision = 'minute', hourCycle = '24' } = options;
  const trimmed = raw.trim();
  if (!trimmed) return { kind: 'empty' };

  const m12 = trimmed.match(/^(\d{1,2})[:.](\d{2})(?:[:.](\d{2}))?\s*([aApP]\.?[mM]\.?)$/);
  if (m12) {
    let hh = Number(m12[1]);
    const mm = Number(m12[2]);
    const ss = m12[3] !== undefined ? Number(m12[3]) : 0;
    const isPm = m12[4]!.toLowerCase().startsWith('p');
    if (hh < 1 || hh > 12 || mm > 59 || ss > 59) return { kind: 'draft' };
    if (hh === 12) hh = isPm ? 12 : 0;
    else if (isPm) hh += 12;
    const base = `${pad2(hh)}:${pad2(mm)}`;
    return { kind: 'valid', value: precision === 'second' ? `${base}:${pad2(ss)}` : base };
  }

  if (hourCycle === '12') return { kind: 'draft' };

  const m24 = trimmed.match(/^(\d{1,2})[:.](\d{2})(?:[:.](\d{2}))?$/);
  if (!m24) return { kind: 'draft' };
  const hh = Number(m24[1]);
  const mm = Number(m24[2]);
  const ss = m24[3] !== undefined ? Number(m24[3]) : 0;
  if (hh > 23 || mm > 59 || ss > 59) return { kind: 'draft' };
  if (precision === 'second' && m24[3] === undefined) {
    return { kind: 'valid', value: `${pad2(hh)}:${pad2(mm)}:00` };
  }
  const base = `${pad2(hh)}:${pad2(mm)}`;
  return { kind: 'valid', value: precision === 'second' ? `${base}:${pad2(ss)}` : base };
}

export function formatTimeDisplay(
  value: string | null | undefined,
  options: { readonly precision?: 'minute' | 'second'; readonly hourCycle?: '24' | '12' } = {},
): string {
  const { precision = 'minute', hourCycle = '24' } = options;
  if (!value) return '';
  const m = value.trim().match(/^(\d{2}):(\d{2})(?::(\d{2}))?$/);
  if (!m) return value;
  const hh24 = Number(m[1]);
  const mm = m[2]!;
  const ss = m[3] ?? '00';
  if (hourCycle === '12') {
    const period = hh24 >= 12 ? 'PM' : 'AM';
    const hh12 = hh24 % 12 === 0 ? 12 : hh24 % 12;
    const base = `${pad2(hh12)}:${mm}`;
    return precision === 'second' ? `${base}:${ss} ${period}` : `${base} ${period}`;
  }
  const base = `${pad2(hh24)}:${mm}`;
  return precision === 'second' ? `${base}:${ss}` : base;
}

export function isTimeOutOfBounds(value: string | null | undefined, min?: string, max?: string): boolean {
  const norm = (v?: string | null) => {
    if (!v) return null;
    const m = v.trim().match(/^(\d{2}):(\d{2})(?::(\d{2}))?$/);
    return m ? `${m[1]}:${m[2]}:${m[3] ?? '00'}` : null;
  };
  const nVal = norm(value);
  if (!nVal) return false;
  const nMin = norm(min);
  const nMax = norm(max);
  if (nMin && nVal < nMin) return true;
  if (nMax && nVal > nMax) return true;
  return false;
}

export function resolveTimePlaceholder(
  precision: 'minute' | 'second' = 'minute',
  hourCycle: '24' | '12' = '24',
  explicit?: string,
): string {
  if (explicit && explicit.trim()) return explicit;
  if (hourCycle === '12') return precision === 'second' ? 'hh:mm:ss AM' : 'hh:mm AM';
  return precision === 'second' ? 'hh:mm:ss' : 'hh:mm';
}

function isValidYmdUi(y: number, m: number, d: number): boolean {
  if (!Number.isInteger(y) || !Number.isInteger(m) || !Number.isInteger(d)) return false;
  if (y < 1 || y > 9999 || m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

export function sanitizeDateDisplayText(
  raw: string,
  format: 'dd-mm-yyyy' | 'dd/mm/yyyy' | 'yyyy-mm-dd' | 'mm/dd/yyyy' = 'dd-mm-yyyy',
): string {
  const sep = format.includes('/') ? '/' : '-';
  return raw.replace(/[^\d/-]/g, '').replace(/[/-]/g, sep);
}

export function formatIsoDateDisplay(
  isoDate: string | null | undefined,
  format: 'dd-mm-yyyy' | 'dd/mm/yyyy' | 'yyyy-mm-dd' | 'mm/dd/yyyy' = 'dd-mm-yyyy',
): string {
  if (!isoDate) return '';
  const m = isoDate.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return '';
  const [, yyyy, mm, dd] = m;
  if (format === 'dd/mm/yyyy') return `${dd}/${mm}/${yyyy}`;
  if (format === 'mm/dd/yyyy') return `${mm}/${dd}/${yyyy}`;
  if (format === 'yyyy-mm-dd') return `${yyyy}-${mm}-${dd}`;
  return `${dd}-${mm}-${yyyy}`;
}

export function parseDateDisplayText(
  raw: string,
  format: 'dd-mm-yyyy' | 'dd/mm/yyyy' | 'yyyy-mm-dd' | 'mm/dd/yyyy' = 'dd-mm-yyyy',
): { readonly kind: 'empty' } | { readonly kind: 'valid'; readonly value: string } | { readonly kind: 'draft' } {
  const trimmed = raw.trim();
  if (!trimmed) return { kind: 'empty' };
  const parts = trimmed.split(/[/-]/);
  if (parts.length !== 3 || parts.some((p) => !/^\d+$/.test(p))) return { kind: 'draft' };
  let y: number;
  let m: number;
  let d: number;
  if (format === 'yyyy-mm-dd') {
    if (parts[0]!.length !== 4) return { kind: 'draft' };
    y = Number(parts[0]);
    m = Number(parts[1]);
    d = Number(parts[2]);
  } else if (format === 'mm/dd/yyyy') {
    if (parts[2]!.length !== 4) return { kind: 'draft' };
    m = Number(parts[0]);
    d = Number(parts[1]);
    y = Number(parts[2]);
  } else {
    if (parts[2]!.length !== 4) return { kind: 'draft' };
    d = Number(parts[0]);
    m = Number(parts[1]);
    y = Number(parts[2]);
  }
  if (!isValidYmdUi(y, m, d)) return { kind: 'draft' };
  return { kind: 'valid', value: `${pad4(y)}-${pad2(m)}-${pad2(d)}` };
}

export function splitDateTimeParts(
  value: string | null | undefined,
  timePrecision: 'minute' | 'second' = 'minute',
): { readonly date: string | null; readonly time: string | null } {
  if (!value) return { date: null, time: null };
  const local = toLocalDateTimeInputValue(value, timePrecision);
  if (!local) return { date: null, time: null };
  const [date, time] = local.split('T');
  return { date: date ?? null, time: time ?? null };
}

export function joinDateTimeParts(
  dateIso: string | null | undefined,
  time24: string | null | undefined,
  wireFormat: 'utc' | 'local' = 'utc',
  timePrecision: 'minute' | 'second' = 'minute',
): string | null {
  if (!dateIso || !time24) return null;
  const dm = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateIso.trim());
  const tm = /^(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(time24.trim());
  if (!dm || !tm) return null;
  const sec = tm[3] ?? '00';
  const local =
    timePrecision === 'second'
      ? `${dm[1]}-${dm[2]}-${dm[3]}T${tm[1]}:${tm[2]}:${sec}`
      : `${dm[1]}-${dm[2]}-${dm[3]}T${tm[1]}:${tm[2]}`;
  return wireFormat === 'local' ? local : localDateTimeToUtcIso(local);
}

export function isDateTimeOutOfBounds(
  value: string | null | undefined,
  min?: string,
  max?: string,
  wireFormat: 'utc' | 'local' = 'utc',
): boolean {
  if (!value || (!min && !max)) return false;
  if (wireFormat === 'utc') {
    const t = Date.parse(value);
    if (Number.isNaN(t)) return false;
    if (min) {
      const tMin = Date.parse(min);
      if (!Number.isNaN(tMin) && t < tMin) return true;
    }
    if (max) {
      const tMax = Date.parse(max);
      if (!Number.isNaN(tMax) && t > tMax) return true;
    }
    return false;
  }
  const norm = (v?: string) => {
    if (!v) return null;
    const m = v.trim().match(/^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?/);
    return m ? `${m[1]}T${m[2]}:${m[3]}:${m[4] ?? '00'}` : null;
  };
  const nVal = norm(value);
  if (!nVal) return false;
  const nMin = norm(min);
  const nMax = norm(max);
  if (nMin && nVal < nMin) return true;
  if (nMax && nVal > nMax) return true;
  return false;
}

// ── Shared Calendar & Time Popover Pure Helpers (Angular UI) ──

export const EMR_UI_CALENDAR_MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
] as const;

export const EMR_UI_CALENDAR_MONTH_SHORT = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
] as const;

export const EMR_UI_CALENDAR_WEEKDAYS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'] as const;
export const EMR_UI_HOURS_24: readonly number[] = Array.from({ length: 24 }, (_, i) => i);
export const EMR_UI_HOURS_12: readonly number[] = [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
export const EMR_UI_MINUTES_60: readonly number[] = Array.from({ length: 60 }, (_, i) => i);

export interface EmrUiCalendarDayCell {
  readonly iso: string;
  readonly day: number;
  readonly inMonth: boolean;
  readonly isSelected: boolean;
  readonly isToday: boolean;
  readonly ariaLabel: string;
}

function daysInMonthUi(year: number, month: number): number {
  if (month === 2) return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0 ? 29 : 28;
  return [4, 6, 9, 11].includes(month) ? 30 : 31;
}

export function todayUiCalendarParts(): { year: number; month: number; day: number; isoDay: string; isoMonth: string; isoYear: string } {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth() + 1;
  const d = now.getDate();
  return {
    year: y,
    month: m,
    day: d,
    isoDay: `${pad4(y)}-${pad2(m)}-${pad2(d)}`,
    isoMonth: `${pad4(y)}-${pad2(m)}`,
    isoYear: pad4(y),
  };
}

export function parseUiIsoParts(iso: string | null | undefined): { year: number; month?: number; day?: number } | null {
  if (!iso) return null;
  const m = /^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?$/.exec(iso.trim());
  if (!m) return null;
  return {
    year: Number(m[1]),
    month: m[2] ? Number(m[2]) : undefined,
    day: m[3] ? Number(m[3]) : undefined,
  };
}

export function stepUiCalendarMonth(year: number, month: number, delta: -1 | 1): { year: number; month: number } {
  let y = year;
  let m = month + delta;
  if (m < 1) {
    m = 12;
    y = Math.max(1, y - 1);
  } else if (m > 12) {
    m = 1;
    y += 1;
  }
  return { year: y, month: m };
}

export function buildUiYearPage(centerYear: number): { startYear: number; endYear: number; years: readonly number[] } {
  const base = Math.max(1, Math.floor((centerYear - 1) / 12) * 12 + 1);
  return {
    startYear: base,
    endYear: base + 11,
    years: Array.from({ length: 12 }, (_, i) => base + i),
  };
}

export function buildUiCalendarMonthGrid(
  viewYear: number,
  viewMonth: number,
  selectedIso: string | null | undefined,
  todayIso: string,
): readonly EmrUiCalendarDayCell[] {
  const firstDow = new Date(viewYear, viewMonth - 1, 1).getDay();
  const leading = (firstDow + 6) % 7;
  const prev = stepUiCalendarMonth(viewYear, viewMonth, -1);
  const prevDays = daysInMonthUi(prev.year, prev.month);
  const curDays = daysInMonthUi(viewYear, viewMonth);
  const next = stepUiCalendarMonth(viewYear, viewMonth, 1);

  const cells: EmrUiCalendarDayCell[] = [];
  for (let i = 0; i < 42; i++) {
    let y = viewYear;
    let m = viewMonth;
    let d = 1;
    let inMonth = true;
    if (i < leading) {
      y = prev.year;
      m = prev.month;
      d = prevDays - (leading - 1 - i);
      inMonth = false;
    } else if (i >= leading + curDays) {
      y = next.year;
      m = next.month;
      d = i - (leading + curDays) + 1;
      inMonth = false;
    } else {
      d = i - leading + 1;
    }
    const iso = `${pad4(y)}-${pad2(m)}-${pad2(d)}`;
    cells.push({
      iso,
      day: d,
      inMonth,
      isSelected: selectedIso === iso,
      isToday: todayIso === iso,
      ariaLabel: `${d} ${EMR_UI_CALENDAR_MONTH_NAMES[m - 1]} ${y}`,
    });
  }
  return cells;
}

export function extractUiTimeParts(value: string | null | undefined): { hour: number; minute: number; second: number } {
  const m = value ? /^(\d{2}):(\d{2})(?::(\d{2}))?/.exec(value) : null;
  if (m) {
    return {
      hour: Math.min(23, Math.max(0, Number(m[1]))),
      minute: Math.min(59, Math.max(0, Number(m[2]))),
      second: Math.min(59, Math.max(0, Number(m[3] ?? '0'))),
    };
  }
  const now = new Date();
  return { hour: now.getHours(), minute: now.getMinutes(), second: now.getSeconds() };
}

export function formatUiTime24(
  hour: number,
  minute: number,
  second: number,
  precision: 'minute' | 'second' = 'minute',
): string {
  return precision === 'second'
    ? `${pad2(hour)}:${pad2(minute)}:${pad2(second)}`
    : `${pad2(hour)}:${pad2(minute)}`;
}

export function nowUiTime24(precision: 'minute' | 'second' = 'minute'): string {
  const now = new Date();
  return formatUiTime24(now.getHours(), now.getMinutes(), now.getSeconds(), precision);
}

/** Mirror of the controller's `formatTextInputCount` (this file must not import controller runtime code). */
export function formatTextInputCount(value: string | null | undefined, maxLength?: number | null): string | null {
  if (maxLength === undefined || maxLength === null || !Number.isFinite(maxLength) || maxLength <= 0) return null;
  return `${(value ?? '').length} / ${Math.floor(maxLength)}`;
}

/** Mirror of the controller's `resolveTextInputEdit` (this file must not import controller runtime code). */
export function resolveTextInputEdit(params: {
  readonly locked: boolean;
  readonly accepted: string | null | undefined;
  readonly proposed: string;
  readonly maxLength?: number | null;
}): { readonly emit: boolean; readonly next: string | null; readonly restore: string } {
  const restore = params.accepted ?? '';
  if (params.locked) return { emit: false, next: params.accepted ?? null, restore };
  const max = params.maxLength;
  const limit = max !== undefined && max !== null && Number.isFinite(max) && max > 0 ? Math.floor(max) : undefined;
  const clipped = limit !== undefined ? params.proposed.slice(0, limit) : params.proposed;
  return { emit: true, next: clipped === '' ? null : clipped, restore };
}

// ─────────────────────────────────────────────────────────────
// Date Input mechanics (mirrored from @drguptavivek/emr-controller, zero runtime import)
// ─────────────────────────────────────────────────────────────

/** Text order a date is shown and typed in. `yyyy`, `yyyy-mm` and `mm-yyyy` are the partial-precision forms. Values on the wire stay ISO. */
export type EmrDateInputFormat =
  | 'dd-mm-yyyy' | 'dd/mm/yyyy' | 'mm-dd-yyyy' | 'mm/dd/yyyy' | 'yyyy-mm-dd' | 'mm-yyyy' | 'yyyy-mm' | 'yyyy';
export type EmrDateInputPrecision = 'day' | 'month' | 'year';
export type EmrDateInputParse =
  | { readonly kind: 'empty' }
  | { readonly kind: 'valid'; readonly value: string }
  | { readonly kind: 'draft' };

/** What every renderer shows when `displayFormat` is unset (en-IN order). */
export const EMR_DATE_INPUT_DEFAULT_FORMAT: EmrDateInputFormat = 'dd-mm-yyyy';

const dateInputPad = (n: number, width = 2): string => String(n).padStart(width, '0');

function dateInputDaysIn(year: number, month: number): number {
  if (month === 2) return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0 ? 29 : 28;
  return [4, 6, 9, 11].includes(month) ? 30 : 31;
}

/** Effective text format for a precision: year always `yyyy`, month always a month-only order, day keeps the base format. */
export function resolveDateInputFormat(
  format: EmrDateInputFormat = EMR_DATE_INPUT_DEFAULT_FORMAT,
  precision: EmrDateInputPrecision = 'day',
): EmrDateInputFormat {
  if (format === 'yyyy' || precision === 'year') return 'yyyy';
  if (format === 'yyyy-mm' || format === 'mm-yyyy') return format;
  if (precision === 'month') return format === 'yyyy-mm-dd' ? 'yyyy-mm' : 'mm-yyyy';
  return format;
}

/** Strips anything a date cannot contain and clips to the format's length, as typed. */
export function sanitizeDateInputText(text: string, format: EmrDateInputFormat = EMR_DATE_INPUT_DEFAULT_FORMAT): string {
  const maxLen = format === 'yyyy' ? 4 : format === 'yyyy-mm' || format === 'mm-yyyy' ? 7 : 10;
  return text.replace(/[^\d\-/. ]/g, '').slice(0, maxLen);
}

/**
 * Reads typed text in display order. Canonical ISO is always accepted, bare digits (numeric keypads) are read in
 * display order, `-` `/` `.` and space separate. Anything incomplete or not a real calendar date is a `draft`.
 */
export function parseDateInputText(
  text: string,
  baseFormat: EmrDateInputFormat = EMR_DATE_INPUT_DEFAULT_FORMAT,
  precision: EmrDateInputPrecision = 'day',
): EmrDateInputParse {
  const format = resolveDateInputFormat(baseFormat, precision);
  const trimmed = text.trim();
  if (trimmed === '') return { kind: 'empty' };

  if (format === 'yyyy') {
    if (!/^\d{4}$/.test(trimmed) || Number(trimmed) < 1) return { kind: 'draft' };
    return { kind: 'valid', value: trimmed };
  }

  if (format === 'yyyy-mm' || format === 'mm-yyyy') {
    const iso = /^(\d{4})-(\d{2})$/.exec(trimmed);
    if (iso) {
      const y = Number(iso[1]), m = Number(iso[2]);
      return y >= 1 && m >= 1 && m <= 12 ? { kind: 'valid', value: `${dateInputPad(y, 4)}-${dateInputPad(m)}` } : { kind: 'draft' };
    }
    const digits = /^\d{6}$/.test(trimmed)
      ? (format === 'yyyy-mm' ? [trimmed.slice(0, 4), trimmed.slice(4, 6)] : [trimmed.slice(0, 2), trimmed.slice(2, 6)])
      : null;
    const parts = digits ?? trimmed.split(/[-/. ]+/);
    if (parts.length !== 2 || parts.some(part => !/^\d+$/.test(part))) return { kind: 'draft' };
    const [a, b] = parts as [string, string];
    const [m, y] = format === 'mm-yyyy' ? [a, b] : [b, a];
    if (y.length !== 4 || m.length > 2) return { kind: 'draft' };
    const year = Number(y), month = Number(m);
    if (year < 1 || month < 1 || month > 12) return { kind: 'draft' };
    return { kind: 'valid', value: `${dateInputPad(year, 4)}-${dateInputPad(month)}` };
  }

  const canonical = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (canonical) {
    const year = Number(canonical[1]), month = Number(canonical[2]), day = Number(canonical[3]);
    return year >= 1 && month >= 1 && month <= 12 && day >= 1 && day <= dateInputDaysIn(year, month)
      ? { kind: 'valid', value: `${dateInputPad(year, 4)}-${dateInputPad(month)}-${dateInputPad(day)}` }
      : { kind: 'draft' };
  }
  const digits = /^\d{8}$/.test(trimmed)
    ? (format === 'yyyy-mm-dd' ? [trimmed.slice(0, 4), trimmed.slice(4, 6), trimmed.slice(6)] : [trimmed.slice(0, 2), trimmed.slice(2, 4), trimmed.slice(4)])
    : null;
  const parts = digits ?? trimmed.split(/[-/. ]+/);
  if (parts.length !== 3 || parts.some(part => !/^\d+$/.test(part))) return { kind: 'draft' };
  const [a, b, c] = parts as [string, string, string];
  const [d, m, y] = format === 'dd-mm-yyyy' || format === 'dd/mm/yyyy'
    ? [a, b, c]
    : format === 'mm-dd-yyyy' || format === 'mm/dd/yyyy' ? [b, a, c] : [c, b, a];
  if (y.length !== 4 || d.length > 2 || m.length > 2) return { kind: 'draft' };
  const year = Number(y), month = Number(m), day = Number(d);
  if (year < 1 || month < 1 || month > 12 || day < 1 || day > dateInputDaysIn(year, month)) return { kind: 'draft' };
  return { kind: 'valid', value: `${dateInputPad(year, 4)}-${dateInputPad(month)}-${dateInputPad(day)}` };
}

/** ISO `YYYY-MM-DD`, `YYYY-MM` or `YYYY` to display text in the effective format; null or malformed shows empty. */
export function formatDateInputText(
  iso: string | null | undefined,
  baseFormat: EmrDateInputFormat = EMR_DATE_INPUT_DEFAULT_FORMAT,
  precision: EmrDateInputPrecision = 'day',
): string {
  const format = resolveDateInputFormat(baseFormat, precision);
  if (!iso) return '';
  if (format === 'yyyy') return /^(\d{4})/.exec(iso)?.[1] ?? '';
  if (format === 'yyyy-mm' || format === 'mm-yyyy') {
    const ym = /^(\d{4})-(\d{2})/.exec(iso);
    if (!ym) return '';
    return format === 'mm-yyyy' ? `${ym[2]}-${ym[1]}` : `${ym[1]}-${ym[2]}`;
  }
  const full = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!full) return '';
  const [, y, m, d] = full;
  switch (format) {
    case 'dd-mm-yyyy': return `${d}-${m}-${y}`;
    case 'dd/mm/yyyy': return `${d}/${m}/${y}`;
    case 'mm-dd-yyyy': return `${m}-${d}-${y}`;
    case 'mm/dd/yyyy': return `${m}/${d}/${y}`;
    default: return `${y}-${m}-${d}`;
  }
}

/** True when an ISO date, month or year (precision read from its length unless given) falls outside the optional `min` / `max`. Bounds compare at the value's precision. */
export function isDateInputOutOfBounds(
  iso: string | null | undefined,
  min?: string,
  max?: string,
  precision?: EmrDateInputPrecision,
): boolean {
  if (!iso) return false;
  const len = precision ? (precision === 'year' ? 4 : precision === 'month' ? 7 : 10) : iso.length >= 10 ? 10 : iso.length >= 7 ? 7 : 4;
  const target = iso.slice(0, len);
  if (target.length < len) return false;
  if (min && min.length >= 4) {
    const prefix = min.slice(0, Math.min(len, min.length));
    if (target.slice(0, prefix.length) < prefix) return true;
  }
  if (max && max.length >= 4) {
    const prefix = max.slice(0, Math.min(len, max.length));
    if (target.slice(0, prefix.length) > prefix) return true;
  }
  return false;
}

/** One typed edit: `emit` says whether to tell the host and `next` what. Drafts, out-of-range dates and locked controls never emit. */
export interface EmrDateInputEdit {
  readonly status: 'locked' | 'empty' | 'valid' | 'draft' | 'out-of-range';
  readonly emit: boolean;
  readonly next: string | null;
}

export function resolveDateInputEdit(params: {
  readonly locked: boolean;
  readonly text: string;
  readonly format?: EmrDateInputFormat;
  readonly precision?: EmrDateInputPrecision;
  readonly min?: string;
  readonly max?: string;
}): EmrDateInputEdit {
  if (params.locked) return { status: 'locked', emit: false, next: null };
  const parsed = parseDateInputText(params.text, params.format, params.precision);
  if (parsed.kind === 'empty') return { status: 'empty', emit: true, next: null };
  if (parsed.kind === 'draft') return { status: 'draft', emit: false, next: null };
  if (isDateInputOutOfBounds(parsed.value, params.min, params.max, params.precision)) {
    return { status: 'out-of-range', emit: false, next: null };
  }
  return { status: 'valid', emit: true, next: parsed.value };
}

/** Widest a non-`fullWidth` date control grows, in px; a Clear button adds its own width. */
export function resolveDateInputMaxWidth(precision: EmrDateInputPrecision = 'day', clearable = false): number {
  const base = precision === 'year' ? 140 : precision === 'month' ? 180 : 224;
  return clearable ? base + 36 : base;
}

// ---- ArrowUp / ArrowDown segment stepping (copy of emr-controller temporal-step.models.ts; parity in emr-date-input.logic.spec.ts) ----

export type EmrUiTemporalStepPattern =
  | 'dd-mm-yyyy' | 'dd/mm/yyyy' | 'mm-dd-yyyy' | 'mm/dd/yyyy' | 'yyyy-mm-dd' | 'mm-yyyy' | 'yyyy-mm' | 'yyyy'
  | 'time' | 'time-seconds';

export interface EmrUiTemporalStep {
  readonly text: string;
  /** Selection to restore so repeated presses keep stepping the same segment. */
  readonly start: number;
  readonly end: number;
}

type TemporalField = 'd' | 'm' | 'y' | 'h' | 'n' | 's';

export function stepTemporalText(
  text: string,
  caret: number,
  delta: 1 | -1,
  pattern: EmrUiTemporalStepPattern,
  hourCycle: '12' | '24' = '24',
): EmrUiTemporalStep | null {
  const runs = [...text.matchAll(/\d+/g)].map(m => ({ start: m.index!, end: m.index! + m[0].length, digits: m[0] }));
  if (!runs.length) return null;
  const isTime = pattern === 'time' || pattern === 'time-seconds';
  const fields: TemporalField[] = isTime ? ['h', 'n', 's'] : (pattern.match(/[dmy]/g)!.filter((c, i, a) => a.indexOf(c) === i) as TemporalField[]);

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
  const at = (f: TemporalField) => { const i = fields.indexOf(f); return i >= 0 && runs[i] ? Number(runs[i]!.digits) : undefined; };

  let next: number;
  if (field === 'y') {
    next = Math.min(9999, Math.max(1, value + delta));
  } else {
    const [lo, hi] = field === 'd'
      ? [1, temporalDaysIn(at('m'), at('y'))]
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

function temporalDaysIn(month?: number, year?: number): number {
  if (!month || month < 1 || month > 12) return 31;
  return new Date(Date.UTC(year && year > 0 ? year : 2000, month, 0)).getUTCDate();
}
