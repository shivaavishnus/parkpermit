import { Icon } from './Icon.jsx';

const ISSUES = [
  {
    key: 'hoursVaries',
    label: 'Hours listed as “varies”',
    note: 'Treated as full day (all three shifts).',
  },
  {
    key: 'sameLotAllChoices',
    label: 'Same lot for every choice',
    note: 'Choices collapsed to one lot.',
  },
  {
    key: 'noLongerOnCampus',
    label: 'No longer on campus',
    note: 'Excluded; you confirm or reinstate.',
  },
  {
    key: 'duplicatePrefs',
    label: 'Repeated lot choices collapsed',
    note: 'Duplicates removed from preferences.',
  },
];

/** E2-S2-T3: summary counts, known data issues, and row-level errors (blocking) and warnings. */
export function ValidationReport({ report }) {
  const { errors, warnings, summary, canAllocate } = report;

  return (
    <section className="card" aria-labelledby="validation-report-heading">
      <h2 id="validation-report-heading">Validation report</h2>
      <p className="page-sub">
        {summary.rowsRead} application rows read &middot; {summary.lots} lots &middot;{' '}
        {summary.applicants} applicants parsed.
      </p>

      <div className="stat-row">
        <div className="stat">
          <strong>{summary.applicants}</strong>
          <span>Applicants</span>
        </div>
        <div className="stat">
          <strong>{summary.lots}</strong>
          <span>Lots</span>
        </div>
        <div className="stat">
          <strong>{errors.length}</strong>
          <span>Blocking errors</span>
        </div>
        <div className="stat">
          <strong>{warnings.length}</strong>
          <span>Warnings</span>
        </div>
      </div>

      {canAllocate ? (
        <p className="alert alert-ok">
          <Icon name="check-circle" />
          <span>No blocking errors. You can run the allocation.</span>
        </p>
      ) : (
        <p className="alert alert-error" role="alert">
          <Icon name="x-circle" />
          <span>
            Blocking errors found. Fix the files and upload again before you can run the allocation.
          </span>
        </p>
      )}

      <h3 className="section">Known data issues</h3>
      <p className="field-hint" style={{ margin: '0.25rem 0 0.75rem' }}>
        Normalised and flagged, never silently fixed.
      </p>
      <ul className="issue-list">
        {ISSUES.map((issue) => (
          <li key={issue.key}>
            <Icon name="flag" />
            <span>
              <strong>
                {issue.label}: {summary.issues[issue.key]}
              </strong>
              <br />
              <span className="muted">{issue.note}</span>
            </span>
          </li>
        ))}
        {summary.issues.pastOccupancyContextOnly && (
          <li>
            <Icon name="info" />
            <span>
              Past occupancy counts include visitors and contractors; shown for context only, not
              used in capacity.
            </span>
          </li>
        )}
      </ul>

      {errors.length > 0 && (
        <>
          <h3 className="section">Errors ({errors.length})</h3>
          <IssueTable issues={errors} caption="Row-level errors" />
        </>
      )}

      {warnings.length > 0 && (
        <>
          <h3 className="section">Warnings ({warnings.length})</h3>
          <IssueTable issues={warnings} caption="Row-level warnings" />
        </>
      )}
    </section>
  );
}

function IssueTable({ issues, caption }) {
  return (
    <div
      className="table-wrap"
      style={{ marginTop: '0.75rem', boxShadow: 'none', border: '1px solid var(--line)' }}
    >
      <table>
        <caption className="visually-hidden">{caption}</caption>
        <thead>
          <tr>
            <th scope="col">File</th>
            <th scope="col">Row</th>
            <th scope="col">Field</th>
            <th scope="col">Message</th>
          </tr>
        </thead>
        <tbody>
          {issues.map((issue, index) => (
            <tr key={`${issue.file}-${issue.row}-${issue.field}-${index}`}>
              <td>{issue.file}</td>
              <td className="tabular">{issue.row}</td>
              <td className="mono">{issue.field || '—'}</td>
              <td>{issue.message}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
