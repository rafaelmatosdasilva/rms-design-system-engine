/** The title of a page. */
export class LaTitle extends HTMLElement {
  connectedCallback() { if (!this.shadowRoot) this.attachShadow({ mode: 'open' }); this.draw(); }
  draw() {
    this.shadowRoot.innerHTML = `<style>:host { display: block; } h1 { margin: 0; color: var(--la-text); font-size: 30px; line-height: 38px; }</style><h1><slot></slot></h1>`;
  }
}
customElements.define('la-title', LaTitle);
