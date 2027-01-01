import './heading.css';

/** A title. Level 1 is the page's, level 2 a group's. */
export function Heading({ level = 2, children }) {
  const Tag = `h${level}`;
  return <Tag className={`sh-heading sh-heading--${level}`}>{children}</Tag>;
}
