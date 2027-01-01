import './row-list.css';

/** Things of one kind, a row each: its name and what explains it on one side, how it stands on the other. */
export function RowList({ label, children }) { return <ul className="sh-rows" aria-label={label}>{children}</ul>; }
