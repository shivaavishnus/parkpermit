import { Link } from 'react-router-dom';
import { Icon } from './Icon.jsx';

const share = (n, total) => (total > 0 ? n / total : 0);
const pct = (x) => `${Math.round(x * 100)}%`;

/**
 * E4-S1-T3, E5-S1-T3: share placed in a chosen lot (with the 1st/2nd/3rd split), plus
 * suggested, unplaced, excluded, open decisions and accessibility.
 */
export function KpiStrip({ summary, termId }) {
  const total = summary.considered || 0;
  const ranks = [1, 2, 3].map((r) => summary.byChoiceRank?.[r] ?? 0);
  const inChoice = summary.inChoicePct ?? share(ranks[0] + ranks[1] + ranks[2], total);
  const access = summary.accessibility;

  return (
    <dl className="kpi-grid">
      <div className="kpi kpi-feature">
        <dt>Placed in a chosen lot</dt>
        <dd>{pct(inChoice)}</dd>
        <dd className="kpi-extra">
          <div className="choice-split" aria-hidden="true">
            {ranks.map((n, i) => (
              <span key={i} className={`c${i + 1}`} style={{ width: pct(share(n, total)) }} />
            ))}
          </div>
          <ul className="choice-legend">
            {ranks.map((n, i) => (
              <li key={i}>
                <strong>{pct(share(n, total))}</strong> {['1st', '2nd', '3rd'][i]} choice
                <span className="visually-hidden"> ({n} applicants)</span>
              </li>
            ))}
          </ul>
        </dd>
      </div>

      {summary.suggested != null && (
        <div className="kpi">
          <dt>Suggested</dt>
          <dd>{summary.suggested}</dd>
        </div>
      )}
      <div className="kpi">
        <dt>Unplaced</dt>
        <dd>{summary.unplaced}</dd>
      </div>
      {summary.excluded != null && (
        <div className="kpi">
          <dt>Excluded</dt>
          <dd>{summary.excluded}</dd>
        </div>
      )}
      <div className="kpi">
        <dt>
          <Icon name="inbox" />
          Open decisions
        </dt>
        <dd>
          {termId ? (
            <Link to={`/terms/${termId}/decisions`}>{summary.openDecisions}</Link>
          ) : (
            summary.openDecisions
          )}
        </dd>
      </div>
      {access && (
        <div className="kpi">
          <dt>
            <Icon name="accessible" />
            Accessible bays
          </dt>
          <dd>
            {access.inAccessibleBay} / {access.holders}
          </dd>
          <dd className="kpi-extra">
            <span className={`badge tone-${access.ok ? 'ok' : 'risk'}`}>
              <Icon name={access.ok ? 'check-circle' : 'alert-triangle'} />
              {access.ok ? 'All holders placed' : `${access.pending} pending`}
            </span>
          </dd>
        </div>
      )}
    </dl>
  );
}
