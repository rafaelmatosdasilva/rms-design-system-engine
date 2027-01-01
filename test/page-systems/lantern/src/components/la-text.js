/** Words to read. */
export class LaText extends HTMLElement {
  connectedCallback() { if (!this.shadowRoot) this.attachShadow({ mode: 'open' }); this.draw(); }
  draw() {
    this.shadowRoot.innerHTML = `<style>:host { display: block; } p { margin: 0; color: var(--la-text-quiet); }</style><p><slot></slot></p>`;
  }
}
customElements.define('la-text', LaText);
