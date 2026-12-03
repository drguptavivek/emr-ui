// ---------------------------------------------------------------------
// L1 primitives
// ---------------------------------------------------------------------
export * from './lib/primitives/emr-button.component';
export * from './lib/primitives/emr-inputs.logic';
export * from './lib/primitives/emr-inputs.component';
export * from './lib/primitives/emr-textarea.component';
export * from './lib/primitives/emr-action-controls.component';
export * from './lib/primitives/emr-specialized-inputs.component';
export * from './lib/primitives/emr-search-select.component';
export * from './lib/primitives/emr-choice.component';
export * from './lib/primitives/emr-radio.component';
export * from './lib/primitives/emr-feedback.component';
export * from './lib/primitives/emr-tabs.component';
export * from './lib/primitives/emr-pagination.component';
export * from './lib/primitives/emr-overlays.component';
export * from './lib/primitives/emr-status-indicators.component';
export * from './lib/primitives/emr-separator.component';
export * from './lib/primitives/emr-likert.component';
export * from './lib/primitives/emr-vas.component';
export * from './lib/primitives/emr-card-layout.component';
export * from './lib/primitives/emr-status-cell.component';
export * from './lib/primitives/emr-stage-stepper.component';
export * from './lib/primitives/emr-stat-tile.component';
export * from './lib/primitives/emr-wave2.logic';
export * from './lib/primitives/emr-tree.component';
export * from './lib/primitives/emr-image.component';
export * from './lib/primitives/emr-wave2-inputs.component';
export * from './lib/primitives/emr-wave2-formatted.component';
export * from './lib/primitives/emr-accordion-panel.directive';
export * from './lib/primitives/emr-wave2-navigation.component';

// ---------------------------------------------------------------------
// L2 fields
// ---------------------------------------------------------------------
export * from './lib/fields/emr-field-frame.component';
export * from './lib/fields/typed-field.logic';
export * from './lib/fields/emr-typed-field.component';
export * from './lib/fields/emr-coded-input.component';
export * from './lib/fields/emr-attestation.component';
export * from './lib/fields/emr-schedule-slot-picker.component';
export * from './lib/fields/emr-identifier-entry.component';
export * from './lib/fields/emr-contract-fields.component';
export * from './lib/fields/emr-clinical-fields.component';
export * from './lib/fields/emr-specialty-fields.component';

// ---------------------------------------------------------------------
// L3 structures
// ---------------------------------------------------------------------
export * from './lib/structures/emr-section-card.component';
export * from './lib/structures/emr-repeatable-group.component';
export * from './lib/structures/emr-clinical-form.component';
export * from './lib/structures/emr-clinical-list.component';
export * from './lib/structures/emr-clinical-matrix.component';
export * from './lib/structures/emr-annotation-toolbar.logic';
export * from './lib/structures/emr-annotation-toolbar.component';
export * from './lib/structures/emr-annotation-list.logic';
export * from './lib/structures/emr-annotation-list.component';
export * from './lib/structures/emr-image-template-picker.logic';
export * from './lib/structures/emr-image-template-picker.component';
export * from './lib/structures/emr-time-axis.logic';
export * from './lib/structures/emr-time-axis.component';
export * from './lib/structures/emr-data-table.logic';
export * from './lib/structures/emr-data-table.component';
export * from './lib/structures/emr-workstation-containers.logic';
export * from './lib/structures/emr-workstation-containers.component';

// ---------------------------------------------------------------------
// L4 domain
// ---------------------------------------------------------------------
export * from './lib/domain/emr-clinical-lists.component';
export * from './lib/domain/emr-patient-banner.component';
export * from './lib/domain/emr-patient-list.component';
export * from './lib/domain/emr-timeline.component';
export * from './lib/domain/emr-app-shell.component';
export * from './lib/domain/emr-left-nav.component';
export * from './lib/domain/emr-right-flyout.component';
export * from './lib/domain/emr-clinical-annotation-canvas.component';
export * from './lib/domain/emr-diagnostic-result-summary.component';
export * from './lib/domain/emr-spectacle-prescription.component';
export * from './lib/domain/emr-dose-schedule.component';
export * from './lib/domain/emr-prescribing-table.component';
export * from './lib/domain/emr-staged-checklist.component';
export * from './lib/domain/emr-pac-checklist.component';
export * from './lib/domain/emr-family-pedigree.component';
export * from './lib/domain/emr-document-upload-queue.component';
export * from './lib/domain/emr-patient-documents.component';
export * from './lib/domain/emr-document-viewer.component';
export * from './lib/domain/emr-order-details.component';
export * from './lib/domain/emr-hierarchy-order-picker.component';
export * from './lib/domain/emr-favourites-panel.component';
export * from './lib/domain/emr-oct-finding-record.component';
export * from './lib/domain/emr-meridian-cross.component';
export * from './lib/domain/emr-ocular-motility-chart.component';
export * from './lib/domain/emr-observation-flowsheet.component';
export * from './lib/domain/emr-observation-trend.component';
export * from './lib/domain/emr-clinical-transcript.component';
export * from './lib/domain/emr-evidence-suggestion-list.component';
export * from './lib/domain/emr-capture-status-bar.component';
export * from './lib/domain/emr-score-result-card.component';
export * from './lib/domain/emr-medication-reconciliation.component';
export * from './lib/domain/emr-work-queue.component';

// ---------------------------------------------------------------------
// L5 recipes (data only)
// ---------------------------------------------------------------------
export * from './lib/recipes/anatomy/index';
export * from './lib/recipes/clinical-schemas/index';

// ---------------------------------------------------------------------
// L6 authoring
// ---------------------------------------------------------------------
export * from './lib/authoring/emr-authoring.logic';
export * from './lib/authoring/emr-field-generator.component';
export * from './lib/authoring/emr-terminology-search.component';
export * from './lib/authoring/emr-validation-rule-editor.component';
export * from './lib/authoring/emr-field-library-picker.component';
export * from './lib/authoring/emr-template-composer.component';
export * from './lib/authoring/emr-template-preview.component';
export * from './lib/authoring/emr-visual-builders.component';

// L4 consent and privacy (shared contracts: emr-controller consent.models / privacy.models)
export * from './lib/domain/emr-consent-capture.component';
export * from './lib/domain/emr-consent-review.component';
export * from './lib/domain/emr-consent-receipt.component';
export * from './lib/domain/emr-consent-status-badge.component';
export * from './lib/domain/emr-sharing-grants.component';
export * from './lib/domain/emr-access-log.component';
export * from './lib/domain/emr-rights-requests.component';
export * from './lib/domain/emr-privacy-centre.component';

// L4 identity & workflow (shared contracts: emr-controller identity.models / workflow.models)
export * from './lib/domain/emr-patient-identity-card.component';
export * from './lib/domain/emr-identifier-check-prompt.component';
export * from './lib/domain/emr-link-cards.component';
export * from './lib/domain/emr-contact-attempt-form.component';
export * from './lib/domain/emr-contact-attempt-summary.component';
export * from './lib/domain/emr-merge-compare.component';
export * from './lib/domain/emr-draft-record-list.component';

// L4 desk, history, records, charts, and mobile/web shell
export * from './lib/domain/emr-desk.component';
export * from './lib/domain/emr-patient-history.component';
export * from './lib/domain/emr-records-and-charts.component';
export * from './lib/domain/emr-mobile-and-web-shell.component';
export * from './lib/domain/emr-encounter-surfaces.component';
export * from './lib/domain/emr-clinical-note-workspace.component';
export * from './lib/domain/emr-ophthalmology-glaucoma-motility.component';
export * from './lib/domain/emr-ophthalmology-cataract-retina-cornea.component';
export * from './lib/domain/emr-hospital-operations.component';
export * from './lib/domain/emr-acute-lab-perioperative.component';
export * from './lib/domain/emr-maternal-peds-specialty-abdm.component';

