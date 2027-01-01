import { Component, signal } from '@angular/core';
import { GaActionComponent } from '../src/components/ga-action.component';
import { GaPlanComponent } from '../src/components/ga-plan.component';
import { GaTextComponent } from '../src/components/ga-text.component';
import { GaTitleComponent } from '../src/components/ga-title.component';

/** Three plans, one to choose. */
@Component({
  selector: 'plans-page',
  standalone: true,
  imports: [GaActionComponent, GaPlanComponent, GaTextComponent, GaTitleComponent],
  template: `<main style="padding: var(--ga-space-xl) var(--ga-space-m)">
    <div style="max-width: var(--ga-screen-desktop); margin: 0 auto; display: grid; grid-template-columns: minmax(0, 1fr); gap: var(--ga-space-l)">
      <div style="display: grid; gap: var(--ga-space-s)">
        <ga-title>Change your plan</ga-title>
        <ga-text>{{ said() }}</ga-text>
      </div>
      <div role="group" aria-label="Plans" style="display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 30ch), 1fr)); gap: var(--ga-space-m)">
        <ga-plan name="Seed" price="6.00 a month" holds="One garden bed, seeds twice a year" [picked]="plan() === 'Seed'" (pick)="plan.set('Seed')"></ga-plan>
        <ga-plan name="Row" price="11.00 a month" holds="Four garden beds, seeds every season" [picked]="plan() === 'Row'" (pick)="plan.set('Row')"></ga-plan>
        <ga-plan name="Field" price="24.00 a month" holds="As many beds as you dig, and a visit in spring" [picked]="plan() === 'Field'" (pick)="plan.set('Field')"></ga-plan>
      </div>
      <div style="display: grid; gap: var(--ga-space-s); justify-items: start">
        <ga-text>{{ plan() }} starts on 1 May. You can change again until then.</ga-text>
        <ga-action (press)="said.set('You have ' + plan() + ' from 1 May.')">Change to {{ plan() }}</ga-action>
      </div>
    </div>
  </main>`,
})
export class PlansPageComponent {
  readonly plan = signal('Row');
  readonly said = signal('You have Seed, 6.00 a month.');
}
