import { useState } from 'react';
import { Button } from '../src/components/Button';
import { Field } from '../src/components/Field';
import { Heading } from '../src/components/Heading';
import { Row } from '../src/components/Row';
import { RowList } from '../src/components/RowList';
import { Tag } from '../src/components/Tag';
import { Text } from '../src/components/Text';

const ORDERS = [
  { id: 'Order 4121', detail: '3 crates to the north dock, placed on Monday', tone: 'wait', stands: 'To pack' },
  { id: 'Order 4118', detail: '1 crate to the south dock, placed on Sunday', tone: 'good', stands: 'Sent' },
  { id: 'Order 4117', detail: '6 crates to the north dock, placed on Saturday', tone: 'good', stands: 'Sent' },
  { id: 'Order 4109', detail: '2 crates to the east dock, placed on Friday', tone: 'good', stands: 'Sent' },
];

/** The orders of the week, to find one and see how it stands. */
export default function Orders() {
  const [find, setFind] = useState('');
  const shown = ORDERS.filter((o) => `${o.id} ${o.detail}`.toLowerCase().includes(find.trim().toLowerCase()));
  return (
    <main style={{ padding: 'var(--sh-space-xl) var(--sh-space-m)' }}>
      <div style={{ maxWidth: 'var(--sh-screen-m)', margin: '0 auto', display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 'var(--sh-space-l)' }}>
        <div style={{ display: 'grid', gap: 'var(--sh-space-s)' }}>
          <Heading level={1}>Orders of this week</Heading>
          <Text tone="quiet">One is still to pack. The van leaves at 16:00.</Text>
        </div>
        <Field label="Find an order" type="search" value={find} onChange={setFind} />
        {shown.length
          ? <RowList label="Orders">{shown.map((o) => <Row key={o.id} title={o.id} detail={o.detail} end={<Tag tone={o.tone}>{o.stands}</Tag>} />)}</RowList>
          : <div style={{ display: 'grid', gap: 'var(--sh-space-s)', justifyItems: 'start' }}><Heading>No order matches</Heading><Text>Try its number or the dock it goes to.</Text><Button onClick={() => setFind('')}>Show every order</Button></div>}
      </div>
    </main>
  );
}
