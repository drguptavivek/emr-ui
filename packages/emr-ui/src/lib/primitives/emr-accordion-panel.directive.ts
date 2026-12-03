import { Directive, TemplateRef, inject, input } from '@angular/core';

/** Rich panel body for one accordion item: `<ng-template emrAccordionPanel="itemId">...</ng-template>` inside `<emr-accordion>`. */
@Directive({ selector: 'ng-template[emrAccordionPanel]', standalone: true })
export class EmrAccordionPanelDirective {
  readonly itemId = input.required<string>({ alias: 'emrAccordionPanel' });
  readonly template = inject<TemplateRef<unknown>>(TemplateRef);
}
