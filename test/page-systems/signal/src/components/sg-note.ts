import { LitElement, html, css } from 'lit';
import { customElement, property } from 'lit/decorators.js';

/** Several lines to write in, the label above them. */
@customElement('sg-note')
export class SgNote extends LitElement {
  static styles = css`
    :host { display: block; }
    label { display: block; margin-bottom: 6px; color: var(--sg-text-quiet); font-size: 15px; line-height: 22px; }
    textarea { display: block; box-sizing: border-box; width: 100%; height: 108px; padding: 10px; border: 1px solid var(--sg-edge); border-radius: 2px; background: var(--sg-ground); color: var(--sg-text); font: inherit; }
    textarea:focus-visible { outline: 2px solid var(--sg-accent); outline-offset: 1px; }
  `;
  /** What is written here. */
  @property() label = '';
  /** The words in it. */
  @property() value = '';

  render() {
    return html`<label for="t">${this.label}</label><textarea id="t" .value=${this.value} @input=${this.typed}></textarea>`;
  }

  typed(e: Event) {
    this.value = (e.target as HTMLTextAreaElement).value;
    this.dispatchEvent(new CustomEvent('words', { detail: this.value }));
  }
}
