import { Band } from '../src/components/Band';
import { Go } from '../src/components/Go';
import { Lead } from '../src/components/Lead';
import { Say } from '../src/components/Say';
import { Shout } from '../src/components/Shout';

/** The page that opens the spring fair. */
export default function Launch() {
  return (
    <main>
      <Band ground="lime">
        <Shout level={1}>The fair is back by the river</Shout>
        <Lead>Three days of boats, lamps and bread, from Friday 14 to Sunday 16 May.</Lead>
        <Go href="#days">See the days</Go>
      </Band>
      <Band>
        <Shout>Come for an hour or for all of it</Shout>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 14ch), 1fr))', gap: 'var(--po-space-3)', width: '100%' }}>
          <Say title="Boats at dusk">Forty lit boats leave the old lock at nine each evening.</Say>
          <Say title="Bread all day">Six ovens on the quay, and a loaf to take home with you.</Say>
          <Say title="Free to enter">No ticket is needed. Bring a lamp if you have one.</Say>
        </div>
      </Band>
      <section id="days"><Band ground="plum">
        <Shout>Friday, Saturday, Sunday</Shout>
        <Lead>Gates open at ten and close at eleven. On Sunday the last boat leaves at eight.</Lead>
      </Band></section>
    </main>
  );
}
