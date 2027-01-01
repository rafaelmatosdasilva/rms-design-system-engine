import './data-table.css';

/** Rows to compare. A column of figures is named in `figures` and lines up on the right. */
export function DataTable({ caption, columns, rows, figures = [] }) {
  const side = (k) => (figures.includes(k) ? 'lg-num' : undefined);
  return (
    <div className="lg-table-box" tabIndex={0} role="group" aria-label={caption}>
      <table className="lg-table">
        <thead><tr>{columns.map((c) => <th key={c} scope="col" className={side(c)}>{c}</th>)}</tr></thead>
        <tbody>{rows.map((r) => <tr key={r[columns[0]]}>{columns.map((c) => <td key={c} className={side(c)}>{r[c]}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );
}
