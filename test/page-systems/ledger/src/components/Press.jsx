import './press.css';

/** What a person presses to act. */
export function Press({ loud = false, onClick, children }) { return <button type="button" className={`lg-press${loud ? ' lg-press--loud' : ''}`} onClick={onClick}>{children}</button>; }
