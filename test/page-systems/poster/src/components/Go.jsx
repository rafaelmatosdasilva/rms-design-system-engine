import './go.css';

/** The one thing a page asks for, as a link to where it is done. */
export function Go({ href, children }) { return <a className="po-go" href={href}>{children}</a>; }
