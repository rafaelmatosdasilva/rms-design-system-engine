import { useState } from 'react';
import { DataTable } from '../src/components/DataTable';
import { Figure } from '../src/components/Figure';
import { Note } from '../src/components/Note';
import { Press } from '../src/components/Press';
import { Title } from '../src/components/Title';

const OPEN = [
  { Crop: 'Barley', Dock: 'North', Sacks: '1,240', Price: '18.40', Worth: '22,816.00' },
  { Crop: 'Oats', Dock: 'North', Sacks: '860', Price: '14.10', Worth: '12,126.00' },
  { Crop: 'Rye', Dock: 'South', Sacks: '2,015', Price: '16.75', Worth: '33,751.25' },
  { Crop: 'Spelt', Dock: 'East', Sacks: '310', Price: '27.20', Worth: '8,432.00' },
  { Crop: 'Wheat', Dock: 'South', Sacks: '4,600', Price: '19.05', Worth: '87,630.00' },
];

/** What is held now, what it is worth and how it moved today. */
export default function Positions({ held = OPEN }) {
  const [read, setRead] = useState('14:02');
  return (
    <main style={{ padding: 'var(--lg-gap-4)' }}>
      <div style={{ maxWidth: 'var(--lg-screen-desk)', margin: '0 auto', display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 'var(--lg-gap-4)' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--lg-gap-3)', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <div><Title level={1}>Open positions</Title><Note>Read at {read}, prices by the sack</Note></div>
          <Press loud onClick={() => setRead('14:03')}>Read the prices again</Press>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 24ch), 1fr))', gap: 'var(--lg-gap-2)' }}>
          <Figure name="Worth now" value="164,755.25" move="1,204.10 more than yesterday" />
          <Figure name="Sacks held" value="9,025" move="310 more than yesterday" />
          <Figure name="Owed to the docks" value="2,418.00" move="96.00 more than yesterday" way="down" />
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 'var(--lg-gap-2)' }}>
          <Title>By crop</Title>
          {held.length === 0 && <Note>Nothing is held now. What you buy shows here.</Note>}
          {held.length > 0 && <DataTable caption="Open positions by crop" columns={['Crop', 'Dock', 'Sacks', 'Price', 'Worth']} figures={['Sacks', 'Price', 'Worth']} rows={held} />}
        </div>
      </div>
    </main>
  );
}
