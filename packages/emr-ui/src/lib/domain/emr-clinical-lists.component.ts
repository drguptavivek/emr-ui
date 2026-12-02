import { ChangeDetectionStrategy, Component, Directive, computed, input, output } from '@angular/core';
import type {
  ClinicalListIntent,
  ClinicalListViewModel,
  EmrClinicalListHeadingLevel,
  EmrClinicalListLabels,
} from '@drguptavivek/emr-controller';
import { EmrClinicalListComponent } from '../structures/emr-clinical-list.component';
import { resolveClinicalListHeadingId } from '../structures/emr-clinical-list.logic';

@Directive()
abstract class DomainClinicalListBase {
  protected abstract readonly preset: (typeof DOMAIN_CLINICAL_LIST_PRESETS)[keyof typeof DOMAIN_CLINICAL_LIST_PRESETS];

  readonly model = input.required<ClinicalListViewModel>();
  readonly headingId = input<string>();
  readonly headingLevel = input<EmrClinicalListHeadingLevel>(2);
  readonly labels = input<Partial<EmrClinicalListLabels>>({});

  readonly intent = output<ClinicalListIntent>();
  readonly focused = output<void>();
  readonly blurred = output<void>();

  readonly resolvedHeadingId = computed(() =>
    resolveClinicalListHeadingId(this.headingId(), this.preset.headingId),
  );
  readonly resolvedModel = computed<ClinicalListViewModel>(() => {
    const model = this.model();
    return { ...model, title: model.title ?? this.labels().title ?? this.preset.title };
  });
}

/** Named L4 clinical-list presets: the wrapper supplies identity defaults while L3 owns rendering. */
const DOMAIN_CLINICAL_LIST_PRESETS = {
  medication: { headingId: 'emr-medication-list-title', title: 'Medications' },
  allergy: { headingId: 'emr-allergy-list-title', title: 'Allergies' },
  chronicDisease: { headingId: 'emr-chronic-list-title', title: 'Chronic diseases' },
  personalHistory: { headingId: 'emr-history-list-title', title: 'Significant personal history' },
} as const;

@Component({
  selector: 'emr-medication-list',
  standalone: true,
  imports: [EmrClinicalListComponent],
  template: `<emr-clinical-list
    [model]="resolvedModel()"
    [headingId]="resolvedHeadingId()"
    [headingLevel]="headingLevel()"
    [labels]="labels()"
    (intent)="intent.emit($event)"
    (focused)="focused.emit()"
    (blurred)="blurred.emit()"
  />`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EmrMedicationListComponent extends DomainClinicalListBase {
  protected readonly preset = DOMAIN_CLINICAL_LIST_PRESETS.medication;
}

@Component({
  selector: 'emr-allergy-list',
  standalone: true,
  imports: [EmrClinicalListComponent],
  template: `<emr-clinical-list
    [model]="resolvedModel()"
    [headingId]="resolvedHeadingId()"
    [headingLevel]="headingLevel()"
    [labels]="labels()"
    (intent)="intent.emit($event)"
    (focused)="focused.emit()"
    (blurred)="blurred.emit()"
  />`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EmrAllergyListComponent extends DomainClinicalListBase {
  protected readonly preset = DOMAIN_CLINICAL_LIST_PRESETS.allergy;
}

@Component({
  selector: 'emr-chronic-disease-list',
  standalone: true,
  imports: [EmrClinicalListComponent],
  template: `<emr-clinical-list
    [model]="resolvedModel()"
    [headingId]="resolvedHeadingId()"
    [headingLevel]="headingLevel()"
    [labels]="labels()"
    (intent)="intent.emit($event)"
    (focused)="focused.emit()"
    (blurred)="blurred.emit()"
  />`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EmrChronicDiseaseListComponent extends DomainClinicalListBase {
  protected readonly preset = DOMAIN_CLINICAL_LIST_PRESETS.chronicDisease;
}

@Component({
  selector: 'emr-personal-history-list',
  standalone: true,
  imports: [EmrClinicalListComponent],
  template: `<emr-clinical-list
    [model]="resolvedModel()"
    [headingId]="resolvedHeadingId()"
    [headingLevel]="headingLevel()"
    [labels]="labels()"
    (intent)="intent.emit($event)"
    (focused)="focused.emit()"
    (blurred)="blurred.emit()"
  />`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EmrPersonalHistoryListComponent extends DomainClinicalListBase {
  protected readonly preset = DOMAIN_CLINICAL_LIST_PRESETS.personalHistory;
}
