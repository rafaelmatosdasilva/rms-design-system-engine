import { Component } from '@angular/core';

/** Words to read. */
@Component({
  selector: 'ga-text',
  standalone: true,
  template: `<p><ng-content /></p>`,
  styles: [`
    p { margin: 0; color: var(--ga-text); }
  `],
})
export class GaTextComponent {}
