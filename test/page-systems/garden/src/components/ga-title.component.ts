import { Component } from '@angular/core';

/** The title of a page. */
@Component({
  selector: 'ga-title',
  standalone: true,
  template: `<h1><ng-content /></h1>`,
  styles: [`
    h1 { margin: 0; color: var(--ga-text); font-size: 38px; line-height: 46px; font-weight: 700; }
  `],
})
export class GaTitleComponent {}
