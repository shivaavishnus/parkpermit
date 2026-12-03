import { Icon } from './Icon.jsx';

function AccessibleMeter({ label, used, cap }) {
  const share = cap > 0 ? Math.min(used / cap, 1) : 0;
  return (
    <div className="stack" style={{ gap: '6px' }}>
      <p>
        {label} accessible bays: {used} / {cap} used.
      </p>
      <span className="meter tone-brand" aria-hidden="true">
        <span className="meter-fill" style={{ '--fill': share }} />
      </span>
    </div>
  );
}

/**
 * E4-S3: accessible bays used/available per vehicle pool at this lot. The confirmation is
 * term-wide (per the story's acceptance criterion). No names: holders are never listed here.
 */
export function AccessibilityPanel({ occupancy, accessibility }) {
  if (!occupancy || !accessibility) return null;

  return (
    <section className="card" aria-labelledby="accessibility-heading">
      <h2 id="accessibility-heading" className="card-title">
        <Icon name="accessible" />
        Accessible bays
      </h2>
      <div className="stack">
        <AccessibleMeter
          label="Car"
          used={occupancy.car.accessibleUsed}
          cap={occupancy.car.accessibleCap}
        />
        <AccessibleMeter
          label="Bike"
          used={occupancy.bike.accessibleUsed}
          cap={occupancy.bike.accessibleCap}
        />
        {accessibility.ok ? (
          <p className="alert alert-ok">
            <Icon name="check-circle" />
            <span>
              Confirmed: every accessibility permit holder in the term is in an accessible bay.
            </span>
          </p>
        ) : (
          <p className="alert alert-warn">
            <Icon name="alert-triangle" />
            <span>
              Needs attention: {accessibility.pending} accessibility permit holder(s) in the term
              are pending a decision.
            </span>
          </p>
        )}
        <p className="field-hint">
          Accessible bays are never shift-shared, oversold or given to non-holders.
        </p>
      </div>
    </section>
  );
}
