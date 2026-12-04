import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ApiRequestError } from '../api/client.js';
import { useRunAllocation, useTerm, useUploadTerm } from '../api/terms.js';
import { Icon } from '../components/Icon.jsx';
import { PageHeader } from '../components/PageState.jsx';
import { ValidationReport } from '../components/ValidationReport.jsx';

const COLUMNS = {
  applications:
    'id, name, type, home_block, vehicle, shift, pref_1, pref_2, pref_3, accessibility_permit, active_on_campus',
  lots: 'lot_id, name, block, car_total, car_accessible, car_visitor, car_reserved, bike_total, bike_accessible, bike_visitor, bike_reserved, dist_A…dist_E, past_peak_count',
};

function DropZone({ id, label, file, onFile, columns }) {
  const [over, setOver] = useState(false);
  return (
    <div
      className={`dropzone${over ? ' is-over' : ''}${file ? ' has-file' : ''}`}
      onDragOver={(event) => {
        event.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(event) => {
        event.preventDefault();
        setOver(false);
        const dropped = event.dataTransfer.files?.[0];
        if (dropped) onFile(dropped);
      }}
    >
      <span className="dropzone-icon" aria-hidden="true">
        <Icon name="file" />
      </span>
      <label htmlFor={id} className="field-label">
        {label}
      </label>
      <span className="field-hint">Drop the file here or choose it.</span>
      <input
        id={id}
        type="file"
        accept=".csv"
        onChange={(event) => onFile(event.target.files[0] ?? null)}
      />
      {file && (
        <span className="file-chosen">
          <Icon name="check-circle" />
          {file.name}
        </span>
      )}
      <code>{columns}</code>
    </div>
  );
}

/** E2-S1-T3 and E2-S2-T3: select both CSVs, confirm a replacement, then review the report. */
export function UploadPage() {
  const { termId } = useParams();
  const [applications, setApplications] = useState(null);
  const [lots, setLots] = useState(null);
  const [report, setReport] = useState(null);
  const [confirming, setConfirming] = useState(false);
  const [runResult, setRunResult] = useState(null);

  const upload = useUploadTerm();
  const { data: term } = useTerm(termId);
  // E10-S4: a term with lots (copied or edited in the app) needs only applications.
  const lotsOptional = (term?.lotCount ?? 0) > 0;
  const ready = Boolean(applications && (lots || lotsOptional));
  const runAllocation = useRunAllocation();

  function submitUpload(confirm) {
    upload.mutate(
      { termId, applications, lots, confirm },
      {
        onSuccess: (result) => {
          setReport(result);
          setConfirming(false);
          setRunResult(null);
        },
        onError: (error) => {
          const needsConfirmation =
            error instanceof ApiRequestError &&
            error.code === 'RULE_BLOCKED' &&
            error.details?.requiresConfirmation;
          setConfirming(Boolean(needsConfirmation));
        },
      },
    );
  }

  function handleSubmit(event) {
    event.preventDefault();
    submitUpload(false);
  }

  function handleCancelReplace() {
    setConfirming(false);
    upload.reset();
  }

  function handleRunAllocation() {
    runAllocation.mutate({ termId }, { onSuccess: (result) => setRunResult(result) });
  }

  const step = runResult ? 3 : report ? 2 : 1;

  return (
    <main>
      <PageHeader
        eyebrow="Prepare the term"
        title="Upload term data"
        sub={
          lotsOptional
            ? 'This term already has lots; upload applications, and lots.csv only to replace them. Synthetic data only.'
            : 'Both files are required. Use synthetic data only (npm run gen:data).'
        }
      />

      <ol className="stepper" aria-label="Progress">
        {['Upload files', 'Review validation', 'Run allocation'].map((label, i) => (
          <li
            key={label}
            className={i + 1 < step ? 'done' : undefined}
            aria-current={i + 1 === step ? 'step' : undefined}
          >
            {label}
          </li>
        ))}
      </ol>

      <form className="card" onSubmit={handleSubmit}>
        <div className="dropzones">
          <DropZone
            id="applications-file"
            label="Applications CSV"
            file={applications}
            onFile={setApplications}
            columns={COLUMNS.applications}
          />
          <DropZone
            id="lots-file"
            label={lotsOptional ? 'Lots CSV (optional)' : 'Lots CSV'}
            file={lots}
            onFile={setLots}
            columns={COLUMNS.lots}
          />
        </div>

        {upload.isError && !confirming && (
          <p role="alert" className="alert alert-error" style={{ marginTop: 'var(--space-4)' }}>
            <Icon name="x-circle" />
            <span>{upload.error.message}</span>
          </p>
        )}

        <div className="form-actions">
          <button type="submit" className="btn btn-primary" disabled={upload.isPending || !ready}>
            <Icon name="upload" />
            {upload.isPending ? 'Uploading…' : 'Upload'}
          </button>
          {!ready && (
            <span className="field-hint">
              {lotsOptional
                ? 'Choose the applications file to continue.'
                : 'Choose both files to continue.'}
            </span>
          )}
        </div>
      </form>

      {confirming && (
        <div
          role="alertdialog"
          aria-labelledby="confirm-replace-heading"
          className="card confirm-card section stack"
        >
          <h2 id="confirm-replace-heading">Replace this term&rsquo;s data?</h2>
          <p>
            This term already has data. Replacing it clears the current proposal; the existing data
            and proposal stay as they are unless you confirm.
          </p>
          <div className="form-actions" style={{ marginTop: 0 }}>
            <button
              type="button"
              className="btn btn-danger"
              onClick={() => submitUpload(true)}
              disabled={upload.isPending}
            >
              Replace and clear proposal
            </button>
            <button type="button" className="btn btn-secondary" onClick={handleCancelReplace}>
              Cancel
            </button>
          </div>
        </div>
      )}

      {report && (
        <div className="section stack">
          <ValidationReport report={report} />
          <div className="form-actions" style={{ marginTop: 0 }}>
            <button
              type="button"
              className="btn btn-primary btn-lg"
              onClick={handleRunAllocation}
              disabled={!report.canAllocate || runAllocation.isPending}
            >
              {runAllocation.isPending ? 'Running…' : 'Run allocation'}
            </button>
            {runAllocation.isError && (
              <p role="alert" className="alert alert-error">
                <Icon name="x-circle" />
                <span>{runAllocation.error.message}</span>
              </p>
            )}
          </div>
        </div>
      )}

      {runResult && (
        <section aria-labelledby="run-result-heading" className="card section stack">
          <h2 id="run-result-heading" className="card-title">
            <Icon name="check-circle" />
            Allocation run
          </h2>
          <p>
            {runResult.summary.placed} placed &middot; {runResult.summary.suggested} suggested
            &middot; {runResult.summary.unplaced} unplaced &middot;{' '}
            {runResult.summary.openDecisions} open decisions.
          </p>
          <div>
            <Link className="btn btn-primary" to={`/terms/${termId}`}>
              View dashboard
              <Icon name="arrow-right" />
            </Link>
          </div>
        </section>
      )}
    </main>
  );
}
