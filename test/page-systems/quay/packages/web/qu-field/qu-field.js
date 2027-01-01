/** One line to type in, its label above it and what is wrong with it under it. */
export class QuField extends HTMLElement {
  static observedAttributes = ['label', 'type', 'autocomplete', 'error'];
  attributeChangedCallback() { if (this.shadowRoot) this.draw(); }
  connectedCallback() { if (!this.shadowRoot) this.attachShadow({ mode: 'open' }); this.draw(); }
  draw() {
    this.shadowRoot.innerHTML = `<style>:host { display: block; } label { display: block; margin-bottom: 4px; color: var(--qu-text); font-size: 14px; line-height: 20px; } input { box-sizing: border-box; width: 100%; height: 44px; padding: 0 12px; border: 1px solid var(--qu-edge); border-radius: 6px; background: var(--qu-ground); color: var(--qu-text); font: inherit; } input:focus-visible { outline: 3px solid var(--qu-main); outline-offset: 1px; } p { margin: 4px 0 0; color: var(--qu-bad); font-size: 14px; line-height: 20px; }</style><label for="f">${this.getAttribute('label') || ''}</label><input id="f" type="${this.getAttribute('type') || 'text'}" autocomplete="${this.getAttribute('autocomplete') || 'off'}" ${this.getAttribute('error') ? 'aria-invalid="true" aria-describedby="e"' : ''}>${this.getAttribute('error') ? `<p id="e">${this.getAttribute('error')}</p>` : ''}`;
    this.shadowRoot.querySelector('input').value = this.typed || '';
    this.shadowRoot.querySelector('input').addEventListener('input', (e) => { this.typed = e.target.value; });
  }
}
customElements.define('qu-field', QuField);
