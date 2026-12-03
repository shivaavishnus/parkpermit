import { Link } from 'react-router-dom';
import { lotStatus } from '../lib/status.js';
import { Icon } from './Icon.jsx';
import { OccupancyBars } from './OccupancyBars.jsx';
import { Badge, StatusBadge } from './StatusBadge.jsx';

/** E4-S1-T2: one card per lot — permits, shift strips, worst status, accessibility, approval. */
export function LotCard({ termId, lot, accessibilityOk }) {
  const status = lotStatus(lot);

  return (
    <li className={`lot-card tone-${status}`}>
      <div className="lot-card-head">
        <span className="block-badge" aria-hidden="true">
          {lot.block ?? lot.lotId.slice(-1)}
        </span>
        <div>
          <h3>
            <Link to={`/terms/${termId}/lots/${lot.lotId}`}>{lot.name}</Link>
          </h3>
        </div>
        <StatusBadge status={status} />
      </div>
      <p className="lot-meta">
        Car permits: {lot.car?.permits ?? 0} &middot; Bike permits: {lot.bike?.permits ?? 0}
      </p>

      <div>
        <OccupancyBars label="Car" pool={lot.car} compact headingLevel={4} />
        <OccupancyBars label="Bike" pool={lot.bike} compact headingLevel={4} />
      </div>

      <div className="lot-card-foot">
        {lot.car?.accessibleCap != null && (
          <Badge tone="brand" icon="accessible">
            Car {lot.car.accessibleUsed}/{lot.car.accessibleCap} · Bike{' '}
            {lot.bike?.accessibleUsed ?? 0}/{lot.bike?.accessibleCap ?? 0}
          </Badge>
        )}
        <Badge
          tone={accessibilityOk ? 'ok' : 'risk'}
          icon={accessibilityOk ? 'check-circle' : 'alert-triangle'}
        >
          {accessibilityOk ? 'Accessibility confirmed' : 'Accessibility needs attention'}
        </Badge>
        {lot.approval?.approved ? (
          <Badge tone="ok" icon="check">
            Approved
          </Badge>
        ) : (
          <Badge tone="neutral">Not approved</Badge>
        )}
        {lot.car?.shared && (
          <span className="badge tone-neutral">
            <Icon name="arrow-right" />
            Shift-shared
          </span>
        )}
      </div>
    </li>
  );
}
