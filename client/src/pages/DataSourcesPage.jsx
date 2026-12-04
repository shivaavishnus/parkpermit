import { useState } from 'react';
import { useImportFile, useImportRuns } from '../api/history.js';
import { Icon } from '../components/Icon.jsx';
import { ErrorState, LoadingState, PageHeader } from '../components/PageState.jsx';

const SOURCES = [
  {
    key: 'gate-counts',
    title: 'Gate counts',
    hint: 'Columns: date, lot_id, vehicle, hour, observed_count. Counts include visitors and contractors; each reading is matched to the term covering its date. The counting system can also send readings to the feed endpoint.',
  },
  {
    key: 'accessibility-records',
    title: 'Accessibility permit records',
    hint: 'Columns: record_id, applicant_id, permit_type, valid_from, valid_until, issued_by. Any other column is dropped and never stored: no medical details are held.',
  },
];

function ImportCard({ source, runs }) {
  const importFile = useImportFile(source.key);
  const [file, setFile] = useState(null);
  const last = runs?.[0];
  return (
    <section className="card stack" aria-labelledby={`${source.key}-heading`}>
      <h2 id={`${source.key}-heading`} className="card-title">
        {source.title}
      </h2>
      <p className="field-hint">{source.hint}</p>
      <p>
        {last
          ? `Last update ${new Date(last.at).toLocaleString()} (${last.via}): ${last.stored} stored, ${last.rejected} rejected.`
          : 'No imports yet.'}
      </p>
      <form
        className="page-actions"
        onSubmit={(e) => {
          e.preventDefault();
          if (file) importFile.mutate(file);
        }}
      >
        <label htmlFor={`${source.key}-file`}>CSV file</label>
        <input
          id={`${source.key}-file`}
          type="file"
          accept=".csv,text/csv"
          onChange={(e) => setFile(e.target.files?.[0] ?? null)}
        />
        <button
          type="submit"
          className="btn btn-primary btn-sm"
          disabled={!file || importFile.isPending}
        >
          <Icon name="upload" />
          {importFile.isPending ? 'Importing…' : 'Import'}
        </button>
      </form>
      {importFile.isError && (
        <p role="alert" className="alert alert-error">
          <Icon name="x-circle" />
          <span>{importFile.error.message}</span>
        </p>
      )}
      {importFile.data && (
        <div role="status" className={`alert alert-${importFile.data.rejected ? 'warn' : 'ok'}`}>
          <span>
            {importFile.data.stored} stored, {importFile.data.rejected} rejected
            {importFile.data.droppedColumns.length
              ? `; columns dropped: ${importFile.data.droppedColumns.join(', ')}`
              : ''}
            .
          </span>
          {importFile.data.problems.length > 0 && (
            <ul>
              {importFile.data.problems.slice(0, 10).map((p) => (
                <li key={`${p.row}-${p.message}`}>
                  Row {p.row}: {p.message}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      {runs?.length > 0 && (
        <div className="table-wrap">
          <table>
            <caption>Recent runs</caption>
            <thead>
              <tr>
                <th scope="col">When</th>
                <th scope="col">Via</th>
                <th scope="col">Rows</th>
                <th scope="col">Stored</th>
                <th scope="col">Rejected</th>
              </tr>
            </thead>
            <tbody>
              {runs.slice(0, 5).map((r) => (
                <tr key={r.id}>
                  <td>{new Date(r.at).toLocaleString()}</td>
                  <td>{r.via}</td>
                  <td>{r.rowsRead}</td>
                  <td>{r.stored}</td>
                  <td>{r.rejected}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

/** E10-S6: data the app does not produce itself, and when each source last updated. */
export function DataSourcesPage() {
  const { data, isLoading, isError, error } = useImportRuns();
  return (
    <main>
      <PageHeader
        eyebrow="History"
        title="Data sources"
        sub="Permits and waitlists come from finalized terms. Gate counts and accessibility records are imported. Synthetic data only."
      />
      {isLoading && <LoadingState message="Loading data sources…" />}
      {isError && <ErrorState message={error.message} />}
      {data && (
        <div className="stack">
          {SOURCES.map((s) => (
            <ImportCard key={s.key} source={s} runs={data[s.key]} />
          ))}
        </div>
      )}
    </main>
  );
}
