/** The title of a page. */
export class QuTitle extends HTMLElement {
  connectedCallback() { if (!this.shadowRoot) this.attachShadow({ mode: 'open' }); this.draw(); }
  draw() {
    this.shadowRoot.innerHTML = `<style>:host { display: block; } h1 { margin: 0; color: var(--qu-text); font-size: 30px; line-height: 38px; }</style><h1><slot></slot></h1>`;
  }
}
customElements.define('qu-title', QuTitle);
