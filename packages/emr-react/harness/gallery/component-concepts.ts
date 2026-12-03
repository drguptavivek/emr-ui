export const COMPONENT_LAYERS = [
  { layer: 0, name: 'Foundations', detail: 'Colors, type, spacing, and other design choices shared by every control.' },
  { layer: 1, name: 'Building blocks', detail: 'Reusable inputs, buttons, navigation, overlays, display elements, and layouts.', example: { selector: 'emr-select', label: 'Select' } },
  { layer: 2, name: 'Record fields', detail: 'Controls that capture one answer in a record. A radio group coordinates choices for one answer. A blood pressure field keeps two readings together.', example: { selector: 'emr-paired-field', label: 'Paired Field' } },
  { layer: 3, name: 'Structures', detail: 'Organize fields and records into reusable forms, lists, and grids.', example: { selector: 'emr-clinical-form', label: 'Clinical Form' } },
  { layer: 4, name: 'Clinical workflows', detail: 'Support a task such as verifying a medication order, recording a dose, or signing a note.', example: { selector: 'emr-inpatient-mar', label: 'Inpatient MAR' } },
  { layer: 5, name: 'Recipes', detail: 'Ready-to-use definitions and presets. A vitals recipe can specify which readings appear in an existing form.' },
  { layer: 6, name: 'Authoring tools', detail: 'Create and preview the definitions used by record fields, forms, and workflows.', example: { selector: 'emr-template-composer', label: 'Template Composer' } },
] as const;

export const COMPONENT_LAYER_NAMES: Readonly<Record<number, string>> = Object.fromEntries(
  COMPONENT_LAYERS.map(({ layer, name }) => [layer, name]),
);

export const COMPONENT_GUIDANCE: Readonly<Record<string, string>> = {
  'emr-select': 'Use one select for one question. To record priority and laterality, give each its own select and its own value.',
  'emr-search-select': 'Search supplied options and return one choice or several choices from the same list. Use a Coded Input field when selections must carry a terminology system and code.',
  'emr-search-input': 'Use Search Input to enter a query. Use Search Select when the user picks a result from a supplied list.',
  'emr-segmented-control': 'Use a few short options to switch the current view, such as List or Grid. The choice takes effect immediately and stays visible. Use tabs for separate sections and Radio Group to record an answer.',
  'emr-icon-button': 'Use a labeled icon for one action, such as play, edit, copy, move up, or unhide. Give repeated buttons an action name that identifies the row or card. The layout determines whether a button is inline or floating.',
  'emr-copy-button': 'Copy one value, such as an MRN, to the clipboard. The host hears copied only after the write succeeds and copyFailed with a reason when it does not. On Expo, pass clipboardWriter from the platform clipboard package.',
  'emr-pagination': 'Move through one list of pages. The host provides the current page and loads the corresponding items.',
  'emr-menu': 'Open a list of actions from a trigger, such as a button. Use Select for a field value.',
  'emr-split-button': 'Run the primary action from the main button or open a menu of alternatives from the adjacent trigger.',
  'emr-popover': 'Reveal optional content near its trigger, such as a tip or explanation. Keep essential question instructions visible.',
  'emr-sheet': 'Open a larger panel for details or controls. A sheet suits content that needs more space than an anchored popover.',
  'emr-field-frame': 'Give a question its label, visible instructions or note, and optional Help disclosure. The input inside the frame keeps its own value behavior.',
  'emr-radio': 'One visible option that can be selected. Use a Radio Group when several options answer the same question.',
  'emr-radio-group': 'Coordinate radio options that answer one question. The group returns one selected value.',
  'emr-paired-input': 'Edit two related values side by side using labels and options you supply. Use Paired Field to capture them as one record item with field validation and assessment status.',
  'emr-paired-field': 'Capture two parts of one record item, such as systolic and diastolic blood pressure. Paired Input provides the generic two-control interaction.',
  'emr-quantity-input': 'Edit a number and choose its unit. Use a record field when the value needs assessment status, clinical validation messages, or a coded unit.',
  'emr-number-input': 'The input shows about five characters by default. Set inputChars to give longer numbers more room. Turn on showSteppers when users need increase and decrease buttons.',
  'emr-clinical-form': 'Short fields use three of twelve columns. Use a wide row for diagnoses and multiline advice. Set span in the field definition to override the default. Fields stack on narrow screens.',
};

export const COMPONENT_PATTERNS = [
  { name: 'Annotation', selectors: /annotation|image-template-picker|image-cropper/ },
  { name: 'Prescribing', selectors: /prescri|dose-schedule|order-details|schedule-slot-picker|medication-(list|reconciliation)|inpatient-mar/ },
  { name: 'Tables and grids', selectors: /-table|-grid|-matrix|flowsheet|inpatient-mar|ward-bed-board/ },
  { name: 'Cards', selectors: /(?:^emr-card$|-card$|-tile$|-banner$|-summary$)/ },
  { name: 'Layouts', selectors: /columns|workspace|section-card|master-detail|app-shell|top-bar$|left-nav|bottom-tab-bar|sheet$|right-flyout/ },
] as const;

/** Building blocks in reading order: each group runs simple → composite. Unlisted L1 selectors land in "Other building blocks". */
export const L1_GROUPS: readonly (readonly [string, readonly string[]])[] = [
  ['Text entry', ['text-input', 'textarea', 'password-input', 'search-input', 'masked-input', 'otp-input']],
  ['Number inputs', ['number-input', 'numeric-stepper']],
  ['Paired and unit inputs', ['quantity-input', 'paired-input']],
  ['Dates and times', ['date-input', 'time-input', 'datetime-input', 'date-range-input']],
  ['Dropdowns and pickers', ['select', 'search-select', 'combobox', 'tree-select', 'tag-input', 'color-picker']],
  ['Sliders and scales', ['slider', 'range-slider', 'vas', 'likert']],
  ['Checkboxes, radios and toggles', ['checkbox', 'checkbox-group', 'radio', 'toggle', 'toggle-group', 'segmented-control']],
  ['Buttons and actions', ['button', 'icon-button', 'split-button', 'menu', 'copy-button']],
  ['Navigation', ['tabs', 'breadcrumbs', 'stage-stepper', 'pagination', 'tree-view']],
  ['Overlays', ['tooltip', 'popover', 'dialog', 'sheet']],
  ['Display and feedback', ['badge', 'chip', 'avatar', 'status-cell', 'stat-tile', 'alert', 'state-message', 'toast', 'progress-bar', 'spinner', 'skeleton']],
  ['Layouts', ['separator', 'card', 'columns', 'field-value-row', 'accordion']],
  ['Images and files', ['file-trigger', 'image-upload', 'image-viewer', 'image-cropper']],
];

const L1_SUBGROUP_BY_SELECTOR = new Map<string, string>(L1_GROUPS.flatMap(([group, names]) => names.map((name) => [`emr-${name}`, group] as const)));
const L1_RANK = new Map<string, number>(L1_GROUPS.flatMap(([, names]) => names).map((name, index) => [`emr-${name}`, index]));

/** Sort key for gallery navigation; only building blocks have an explicit order, other layers keep manifest order. */
export function componentRank(selector: string): number {
  return L1_RANK.get(selector) ?? Number.MAX_SAFE_INTEGER;
}

export function componentSubgroup(
  selector: string,
  layer: number,
  categories: readonly string[],
  categoryLabels: Readonly<Record<string, string>>,
): string {
  if (layer === 1) return L1_SUBGROUP_BY_SELECTOR.get(selector) ?? 'Other building blocks';
  if (layer === 2) {
    if (/range|duration|date|time|acuity|paired|refraction/.test(selector)) return 'Measurements and dates';
    if (/attachment|signature|image|macro-text/.test(selector)) return 'Notes and attachments';
    if (/radio|coded|scale|laterality/.test(selector)) return 'Choices and scales';
    return 'Field building blocks';
  }
  if (layer === 3) {
    if (/annotation|image-template/.test(selector)) return 'Annotation';
    if (/table|list|grid|matrix|chart|time-axis/.test(selector)) return 'Lists and grids';
    return 'Forms and workspaces';
  }
  if (layer === 4) {
    if (COMPONENT_PATTERNS[0].selectors.test(selector)) return 'Annotation';
    if (COMPONENT_PATTERNS[1].selectors.test(selector)) return 'Prescribing';
    const category = categories.find((value) => value !== 'shared' && categoryLabels[value]);
    return category ? categoryLabels[category]! : 'Other workflows';
  }
  return 'Templates and field design';
}
