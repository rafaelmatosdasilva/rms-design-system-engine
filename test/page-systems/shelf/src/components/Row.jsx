import './row-list.css';

/** One row of a RowList. */
export function Row({ title, detail, end }) {
  return <li className="sh-row"><div><div className="sh-row-title">{title}</div><div className="sh-row-detail">{detail}</div></div><div className="sh-row-end">{end}</div></li>;
}
