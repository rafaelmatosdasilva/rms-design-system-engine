import { LitElement, html, css } from 'lit';
import { customElement, property } from 'lit/decorators.js';

/** Words that explain something else. */
@customElement('sg-quiet')
export class SgQuiet extends LitElement {
  static styles = css`
    p { margin: 0; color: var(--sg-text-quiet); font-size: 15px; line-height: 22px; }
    :host { display: block; }
  `;

  render() { return html`<p><slot></slot></p>`; }
}
