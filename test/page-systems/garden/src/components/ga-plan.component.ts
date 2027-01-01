import { Component, input, output } from '@angular/core';

/** One offer among a few: its name, its price and what it holds. Pressing it picks it. */
@Component({
  selector: 'ga-plan',
  standalone: true,
  template: `<button type="button" [attr.aria-pressed]="picked()" (click)="pick.emit()"><span class="name">{{ name() }}</span><span class="price">{{ price() }}</span><span class="holds">{{ holds() }}</span></button>`,
  styles: [`
    :host { display: block; height: 100%; }
    button { display: grid; gap: 8px; align-content: start; width: 100%; height: 100%; padding: 20px; border: 2px solid var(--ga-border-strong); border-radius: 20px; background: var(--ga-card); color: var(--ga-text); font: inherit; text-align: left; cursor: pointer; }
    button[aria-pressed="true"] { border-color: var(--ga-leaf); background: var(--ga-leaf-soft); }
    button:focus-visible { outline: 3px solid var(--ga-leaf); outline-offset: 3px; }
    .name { font-weight: 700; }
    .price { font-size: 28px; line-height: 36px; }
    .holds { color: var(--ga-text-quiet); font-size: 14px; line-height: 22px; }
  `],
})
export class GaPlanComponent {
  /** What the offer is called. */
  readonly name = input.required<string>();
  /** What it costs. */
  readonly price = input.required<string>();
  /** What it holds, in a line. */
  readonly holds = input('');
  readonly picked = input(false);
  /** Said when it is pressed. */
  readonly pick = output<void>();
}
