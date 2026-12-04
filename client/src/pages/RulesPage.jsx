import { useRules } from '../api/history.js';
import { ErrorState, LoadingState, PageHeader } from '../components/PageState.jsx';
import { pct } from '../lib/format.js';

/** E10-S8: the rules the allocation uses, read-only. */
export function RulesPage() {
  const { data, isLoading, isError, error } = useRules();
  if (isLoading) return <LoadingState message="Loading campus rules…" />;
  if (isError) return <ErrorState message={error.message} />;
  const { current, published, terms } = data;
  const priority = Object.entries(current.typeRank)
    .sort((a, b) => a[1] - b[1])
    .map(([t]) => t);
  return (
    <main>
      <PageHeader
        eyebrow="Policy"
        title="Campus rules"
        sub="What the allocation applies. Changing a rule is a campus policy decision, not a setting here."
      />
      <div className="stack">
        <section className="card" aria-labelledby="priority-heading">
          <h2 id="priority-heading" className="card-title">
            Priority and permit limits
          </h2>
          <dl className="detail-list">
            <dt>Order</dt>
            <dd>
              Accessibility permit holders first (accessible bays only), then {priority.join(' > ')}
            </dd>
            <dt>Tie-breaks</dt>
            <dd>
              {published?.priority?.tie_breakers?.join('; ') ??
                'distance from lot to home block, then application id'}
            </dd>
            <dt>Choices</dt>
            <dd>Up to {current.maxChoices} lots; repeated choices are collapsed</dd>
            {published?.permit_limits && (
              <>
                <dt>Permits</dt>
                <dd>{published.permit_limits.per_applicant_per_term} per applicant per term</dd>
              </>
            )}
          </dl>
        </section>
        <section className="card" aria-labelledby="shift-heading">
          <h2 id="shift-heading" className="card-title">
            Shifts and capacity
          </h2>
          <dl className="detail-list">
            {current.windows.map((w) => (
              <FragmentRow key={w} term={w} value={current.windowHours[w]} />
            ))}
            <dt>Varies</dt>
            <dd>Treated as all three windows</dd>
            <dt>General capacity</dt>
            <dd>Total − accessible − visitor − reserved bays, per window</dd>
            <dt>Sharing</dt>
            <dd>
              Bays may be shared across windows; peak per window must stay at or below 100% unless
              you record an override reason
            </dd>
            <dt>Risk flag</dt>
            <dd>At or above {pct(current.riskThreshold)} of general capacity</dd>
            <dt>Accessible bays</dt>
            <dd>Holders only, one per bay, never shared, never oversold, no override</dd>
            <dt>Past occupancy</dt>
            <dd>Context only (includes visitors and contractors); never used in capacity</dd>
          </dl>
        </section>
        <section className="card" aria-labelledby="terms-heading">
          <h2 id="terms-heading" className="card-title">
            Rules used by each term
          </h2>
          <ul className="msg-list">
            {terms.map((t) => (
              <li key={t.termId}>
                {t.termName}: run {new Date(t.runAt).toLocaleString()} —{' '}
                {t.sameAsCurrent ? 'same as the current rules' : 'different from the current rules'}
              </li>
            ))}
          </ul>
        </section>
      </div>
    </main>
  );
}

function FragmentRow({ term, value }) {
  return (
    <>
      <dt style={{ textTransform: 'capitalize' }}>{term}</dt>
      <dd>{value}</dd>
    </>
  );
}
