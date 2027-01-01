import './shout.css';

/** The words a page opens with (level 1), and those a band opens with (level 2). */
export function Shout({ level = 2, children }) { const Tag = `h${level}`; return <Tag className={`po-shout po-shout--${level}`}>{children}</Tag>; }
