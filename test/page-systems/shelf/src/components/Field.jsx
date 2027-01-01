import { useId } from 'react';
import './field.css';

/** One line to type in, its label above it. */
export function Field({ label, type = 'text', value, onChange }) {
  const id = useId();
  return <div className="sh-field"><label htmlFor={id}>{label}</label><input id={id} type={type} value={value} onChange={(e) => onChange(e.target.value)} /></div>;
}
