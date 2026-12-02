/** E2-S2-T3: row-level errors (blocking) and warnings, plus known-issue counts. */
export function ValidationReport({ report }) {
  const { errors, warnings, summary, canAllocate } = report;

  return (
    <section aria-labelledby="validation-report-heading">
      <h2 id="validation-report-heading">Validation report</h2>
      <p>
        {summary.rowsRead} application rows read &middot; {summary.lots} lots &middot;{' '}
        {summary.applicants} applicants parsed.
      </p>
      {canAllocate ? (
        <p>No blocking errors. You can run the allocation.</p>
      ) : (
        <p role="alert">
          Blocking errors found. Fix the files and upload again before you can run the allocation.
        </p>
      )}

      {errors.length > 0 && (
        <>
          <h3>Errors ({errors.length})</h3>
          <IssueTable issues={errors} caption="Row-level errors" />
        </>
      )}

      {warnings.length > 0 && (
        <>
          <h3>Warnings ({warnings.length})</h3>
          <IssueTable issues={warnings} caption="Row-level warnings" />
        </>
      )}

      <h3>Known data issues</h3>
      <ul>
        <li>Hours listed as &ldquo;varies&rdquo;: {summary.issues.hoursVaries}</li>
        <li>Same lot for every choice: {summary.issues.sameLotAllChoices}</li>
        <li>No longer on campus: {summary.issues.noLongerOnCampus}</li>
        <li>Repeated lot choices collapsed: {summary.issues.duplicatePrefs}</li>
        {summary.issues.pastOccupancyContextOnly && (
          <li>
            Past occupancy counts include visitors and contractors; shown for context only, not used
            in capacity.
          </li>
        )}
      </ul>
    </section>
  );
}

function IssueTable({ issues, caption }) {
  return (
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
            <td>{issue.row}</td>
            <td>{issue.field || '—'}</td>
            <td>{issue.message}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
