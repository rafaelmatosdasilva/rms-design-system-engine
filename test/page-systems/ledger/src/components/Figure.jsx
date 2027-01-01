import './figure.css';

/** One figure, its name over it and how it moved under it. */
export function Figure({ name, value, move, way = 'up' }) {
  return <div className="lg-figure"><div className="lg-figure-name">{name}</div><div className="lg-figure-value">{value}</div><div className={`lg-figure-move lg-figure-move--${way}`}>{move}</div></div>;
}
