/**
 * E4-S3: accessible bays used/available per vehicle pool at this lot. The confirmation tick
 * is term-wide (per the story's acceptance criterion), not specific to this lot.
 */
export function AccessibilityPanel({ occupancy, accessibility }) {
  if (!occupancy || !accessibility) return null;

  return (
    <section aria-labelledby="accessibility-heading">
      <h3 id="accessibility-heading">Accessibility</h3>
      <ul>
        <li>
          Car accessible bays: {occupancy.car.accessibleUsed} / {occupancy.car.accessibleCap} used.
        </li>
        <li>
          Bike accessible bays: {occupancy.bike.accessibleUsed} / {occupancy.bike.accessibleCap}{' '}
          used.
        </li>
      </ul>
      <p>
        {accessibility.ok ? (
          <>✓ Confirmed: every accessibility permit holder in the term is in an accessible bay.</>
        ) : (
          <>
            ⚠ Needs attention: {accessibility.pending} accessibility permit holder(s) in the term
            are pending a decision.
          </>
        )}
      </p>
    </section>
  );
}
