import { LitElement, html, css } from 'lit';
import { customElement, property } from 'lit/decorators.js';

/** What a person presses to act. */
@customElement('sg-press')
export class SgPress extends LitElement {
  static styles = css`
    button { min-height: 44px; padding: 0 20px; border: 1px solid var(--sg-accent); border-radius: 2px; background: var(--sg-accent); color: var(--sg-on-accent); font: inherit; cursor: pointer; }
    button:focus-visible { outline: 2px solid var(--sg-text); outline-offset: 2px; }
  `;

  render() { return html`<button type="button"><slot></slot></button>`; }
}
