import { STATUS } from '../lib/status.js';
import { Icon } from './Icon.jsx';

/** Occupancy status as colour + icon + word, never colour alone (WCAG 1.4.1). */
export function StatusBadge({ status }) {
  const meta = STATUS[status] ?? STATUS.ok;
  return (
    <span className={`badge tone-${status}`}>
      <Icon name={meta.icon} />
      {meta.label}
    </span>
  );
}

/** A generic badge with an optional icon. */
export function Badge({ tone = 'neutral', icon, children, className = '' }) {
  return (
    <span className={`badge tone-${tone} ${className}`.trim()}>
      {icon && <Icon name={icon} />}
      {children}
    </span>
  );
}
