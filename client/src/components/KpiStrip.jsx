/** E4-S1-T3: placement rate per choice rank, plus unplaced and open-decision counts. */
export function KpiStrip({ summary }) {
  const total = summary.considered || 1;
  const pct = (rank) => `${Math.round(((summary.byChoiceRank[rank] ?? 0) / total) * 100)}%`;

  return (
    <dl className="kpi-strip">
      <div>
        <dt>Choice 1</dt>
        <dd>{pct(1)}</dd>
      </div>
      <div>
        <dt>Choice 2</dt>
        <dd>{pct(2)}</dd>
      </div>
      <div>
        <dt>Choice 3</dt>
        <dd>{pct(3)}</dd>
      </div>
      <div>
        <dt>Unplaced</dt>
        <dd>{summary.unplaced}</dd>
      </div>
      <div>
        <dt>Open decisions</dt>
        <dd>{summary.openDecisions}</dd>
      </div>
    </dl>
  );
}
