import './band.css';

/** A part of a page, its colour from one side of the screen to the other. */
export function Band({ ground = 'paper', children }) { return <section className={`po-band po-band--${ground}`}><div className="po-band-in">{children}</div></section>; }
