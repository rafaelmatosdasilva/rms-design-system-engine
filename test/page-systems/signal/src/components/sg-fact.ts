import { LitElement, html, css } from 'lit';
import { customElement, property } from 'lit/decorators.js';

/** One fact, its name over it. */
@customElement('sg-fact')
export class SgFact extends LitElement {
  static styles = css`
    :host { display: block; }
    .name { color: var(--sg-text-quiet); font-size: 15px; line-height: 22px; }
  `;
  /** What the fact is. */
  @property() name = '';
  render() { return html`<div class="name">${this.name}</div><div><slot></slot></div>`; }
}
