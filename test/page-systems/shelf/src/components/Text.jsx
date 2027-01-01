import './text.css';

/** Words to read. Quiet is for what explains something else. */
export function Text({ tone = 'plain', children }) { return <p className={`sh-text sh-text--${tone}`}>{children}</p>; }
