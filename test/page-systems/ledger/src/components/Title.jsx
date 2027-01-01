import './title.css';

/** What a page or a panel is about. The page's is level 1. */
export function Title({ level = 2, children }) { const Tag = `h${level}`; return <Tag className={`lg-title lg-title--${level}`}>{children}</Tag>; }
