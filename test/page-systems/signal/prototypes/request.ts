import { LitElement, html } from 'lit';
import '../src/components/sg-entry.ts';
import '../src/components/sg-fact.ts';
import '../src/components/sg-note.ts';
import '../src/components/sg-press.ts';
import '../src/components/sg-quiet.ts';
import '../src/components/sg-title.ts';

/** One request, answered with what is known about it beside it. */
export class RequestPage extends LitElement {
  static properties = { answer: { state: true }, sent: { state: true }, said: { state: true } };

  constructor() {
    super();
    this.answer = '';
    this.sent = [];
    this.said = '';
  }

  send() {
    const words = this.answer.trim();
    this.said = words ? 'Sent. First customer reads it by mail.' : 'Write an answer first.';
    if (words) this.sent = [...this.sent, words];
    this.answer = '';
  }

  render() {
    return html`<main style="padding: var(--sg-space-800) var(--sg-space-400)">
      <div style="max-width: var(--sg-screen-broad); margin: 0 auto; display: grid; grid-template-columns: minmax(0, 1fr); gap: var(--sg-space-400)">
        <div style="display: grid; gap: var(--sg-space-100)">
          <sg-title words="The lamp came without its shade"></sg-title>
          <sg-quiet>Request 218, open since Monday</sg-quiet>
        </div>
        <div style="display: flex; flex-wrap: wrap; gap: var(--sg-space-800); align-items: flex-start">
          <div style="flex: 999 1 60%; min-width: min(100%, 45ch); display: grid; grid-template-columns: minmax(0, 1fr); gap: var(--sg-space-400)">
            <div>
              <sg-entry who="First customer, Monday at 09:12">The box holds the lamp and its cable, and no shade. I need it before the weekend.</sg-entry>
              <sg-entry who="Support, Monday at 10:40">A shade is in the east store. Shall we send it, or keep it for you there?</sg-entry>
              <sg-entry who="First customer, Tuesday at 08:05">Please send it. I am home on Thursday.</sg-entry>
              ${this.sent.map((words) => html`<sg-entry who="Support, now">${words}</sg-entry>`)}
            </div>
            <sg-note label="Your answer" .value=${this.answer} @words=${(e) => { this.answer = e.detail; }}></sg-note>
            <div style="display: grid; gap: var(--sg-space-200); justify-items: start"><sg-press @click=${() => this.send()}>Send the answer</sg-press><div role="status">${this.said ? html`<sg-quiet>${this.said}</sg-quiet>` : ''}</div></div>
          </div>
          <aside style="flex: 1 1 30ch; display: grid; grid-template-columns: minmax(0, 1fr); gap: var(--sg-space-400)">
            <sg-fact name="Order">Lamp 41, bought on Friday</sg-fact>
            <sg-fact name="Goes to">14 Alder Road, North Dock</sg-fact>
            <sg-fact name="Paid">64.00 by card</sg-fact>
          </aside>
        </div>
      </div>
    </main>`;
  }
}
customElements.define('request-page', RequestPage);
