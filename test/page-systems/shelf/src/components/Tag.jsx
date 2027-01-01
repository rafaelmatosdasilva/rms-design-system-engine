import './tag.css';

/** How something stands, in one or two words. */
export function Tag({ tone = 'good', children }) { return <span className={`sh-tag sh-tag--${tone}`}>{children}</span>; }
