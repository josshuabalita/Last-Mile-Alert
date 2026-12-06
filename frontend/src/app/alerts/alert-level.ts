import { Component, computed, input } from '@angular/core';
import { severityStyle } from '../core/format';
import { hazardIcon } from '../core/hazard-icon';
import type { Severity } from '../core/models';

/** The warning level as a coloured sign: hazard, word and 4-step meter. */
@Component({
  selector: 'app-alert-level',
  template: `
    <svg
      class="size-7"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      <path [attr.d]="icon()" />
    </svg>
    <span class="text-[11px] font-extrabold tracking-wide uppercase">{{ severity() }}</span>
    <span class="flex gap-0.5" aria-hidden="true">
      @for (step of [1, 2, 3, 4]; track step) {
        <span class="h-1 w-2.5 bg-current" [class.opacity-25]="step > style().level"></span>
      }
    </span>
  `,
  host: { '[class]': '"flex flex-col items-center justify-center gap-1.5 " + style().sign' },
})
export class AlertLevel {
  readonly severity = input.required<Severity>();
  readonly type = input.required<string>();

  protected readonly style = computed(() => severityStyle(this.severity()));
  protected readonly icon = computed(() => hazardIcon(this.type()));
}
