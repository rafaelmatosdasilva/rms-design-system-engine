/** What a page asks for. */
export class QuButton extends HTMLElement {
  connectedCallback() { if (!this.shadowRoot) this.attachShadow({ mode: 'open' }); this.draw(); }
  draw() {
    this.shadowRoot.innerHTML = `<style>button { min-height: 44px; padding: 0 24px; border: 0; border-radius: 6px; background: var(--qu-main); color: var(--qu-on-main); font: inherit; font-weight: 700; cursor: pointer; } button:focus-visible { outline: 3px solid var(--qu-text); outline-offset: 2px; }</style><button type="button"><slot></slot></button>`;
  }
}
customElements.define('qu-button', QuButton);
