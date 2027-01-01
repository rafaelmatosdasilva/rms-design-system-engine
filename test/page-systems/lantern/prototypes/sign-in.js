import '../src/components/la-button.js';
import '../src/components/la-field.js';
import '../src/components/la-text.js';
import '../src/components/la-title.js';

/** Signing in: a mail and a password. */
export class SignInPage extends HTMLElement {
  connectedCallback() {
    this.attachShadow({ mode: 'open' }).innerHTML = `<main style="padding: var(--la-space-l) var(--la-space-m)">
      <div style="max-width: var(--la-screen-form); margin: 0 auto; display: grid; grid-template-columns: minmax(0, 1fr); gap: var(--la-space-l)">
        <div style="display: grid; gap: var(--la-space-s)">
          <la-title>Sign in</la-title>
          <la-text>Use the mail you gave at the front desk.</la-text>
        </div>
        <div style="display: grid; gap: var(--la-space-m)">
          <la-field id="mail" label="Mail" type="email" autocomplete="email"></la-field>
          <la-field id="word" label="Password" type="password" autocomplete="current-password"></la-field>
        </div>
        <div style="display: grid; gap: var(--la-space-s); justify-items: start">
          <la-button id="go">Sign in</la-button>
          <div role="status"><la-text id="said"></la-text></div>
        </div>
      </div>
    </main>`;
    const at = (id) => this.shadowRoot.getElementById(id);
    at('go').addEventListener('click', () => {
      for (const [id, need] of [['mail', 'Type your mail.'], ['word', 'Type your password.']]) at(id).setAttribute('error', at(id).typed ? '' : need);
      at('said').textContent = at('mail').typed && at('word').typed ? 'Signed in.' : '';
    });
  }
}
customElements.define('sign-in-page', SignInPage);
