import './button.css';

/** What a person presses to act. One loud button on a page. */
export function Button({ tone = 'quiet', onClick, children }) { return <button type="button" className={`sh-button sh-button--${tone}`} onClick={onClick}>{children}</button>; }
