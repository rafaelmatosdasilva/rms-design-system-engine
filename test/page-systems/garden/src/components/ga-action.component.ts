import { Component, output } from '@angular/core';

/** What a page asks for. One on a page. */
@Component({
  selector: 'ga-action',
  standalone: true,
  template: `<button type="button" (click)="press.emit()"><ng-content /></button>`,
  styles: [`
    button { min-height: 48px; padding: 8px 28px; border: 0; border-radius: 24px; background: var(--ga-leaf); color: var(--ga-on-leaf); font: inherit; font-weight: 700; cursor: pointer; }
    button:focus-visible { outline: 3px solid var(--ga-text); outline-offset: 3px; }
  `],
})
export class GaActionComponent {
  /** Said when it is pressed. */
  readonly press = output<void>();
}
