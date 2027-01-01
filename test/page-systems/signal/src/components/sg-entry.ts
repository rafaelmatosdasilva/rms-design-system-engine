import { LitElement, html, css } from 'lit';
import { customElement, property } from 'lit/decorators.js';

/** One thing said in a conversation: who, when and the words. */
@customElement('sg-entry')
export class SgEntry extends LitElement {
  static styles = css`
    :host { display: block; }
    article { padding: 20px 0; border-top: 1px solid var(--sg-hairline); }
    .who { margin: 0 0 6px; color: var(--sg-text-quiet); font-size: 15px; line-height: 22px; }
    .words { margin: 0; }
  `;
  /** Who said it, and when. */
  @property() who = '';
  render() { return html`<article><p class="who">${this.who}</p><p class="words"><slot></slot></p></article>`; }
}
