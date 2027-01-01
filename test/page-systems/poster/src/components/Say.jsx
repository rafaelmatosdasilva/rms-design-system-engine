import './say.css';

/** A reason, its title over its words. */
export function Say({ title, children }) { return <div className="po-say"><h3 className="po-say-title">{title}</h3><p className="po-say-words">{children}</p></div>; }
