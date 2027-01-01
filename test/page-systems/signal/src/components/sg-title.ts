import { LitElement, html, css } from 'lit';
import { customElement, property } from 'lit/decorators.js';

/** What a page is about. */
@customElement('sg-title')
export class SgTitle extends LitElement {
  static styles = css`
    h1 { margin: 0; color: var(--sg-text); font-size: 34px; line-height: 42px; font-weight: 400; overflow-wrap: anywhere; }
    :host { display: block; }
  `;
  /** Its words. */
  @property() words = '';
  render() { return html`<h1>${this.words}</h1>`; }
}
