import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ApiRequestError } from '../api/client.js';
import { useRunAllocation, useUploadTerm } from '../api/terms.js';
import { ValidationReport } from '../components/ValidationReport.jsx';

/** E2-S1-T3 and E2-S2-T3: select both CSVs, confirm a replacement, then review the report. */
export function UploadPage() {
  const { termId } = useParams();
  const [applications, setApplications] = useState(null);
  const [lots, setLots] = useState(null);
  const [report, setReport] = useState(null);
  const [confirming, setConfirming] = useState(false);
  const [runResult, setRunResult] = useState(null);

  const upload = useUploadTerm();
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

  return (
    <main>
      <h1>Upload term data</h1>
      <form onSubmit={handleSubmit}>
        <div>
          <label htmlFor="applications-file">Applications CSV</label>
          <input
            id="applications-file"
            type="file"
            accept=".csv"
            onChange={(event) => setApplications(event.target.files[0] ?? null)}
          />
        </div>
        <div>
          <label htmlFor="lots-file">Lots CSV</label>
          <input
            id="lots-file"
            type="file"
            accept=".csv"
            onChange={(event) => setLots(event.target.files[0] ?? null)}
          />
        </div>

        {upload.isError && !confirming && <p role="alert">{upload.error.message}</p>}

        <button type="submit" disabled={upload.isPending || !applications || !lots}>
          {upload.isPending ? 'Uploading…' : 'Upload'}
        </button>
      </form>

      {confirming && (
        <div role="alertdialog" aria-labelledby="confirm-replace-heading">
          <h2 id="confirm-replace-heading">Replace this term&rsquo;s data?</h2>
          <p>
            This term already has data. Replacing it clears the current proposal; the existing data
            and proposal stay as they are unless you confirm.
          </p>
          <button type="button" onClick={() => submitUpload(true)} disabled={upload.isPending}>
            Replace and clear proposal
          </button>
          <button type="button" onClick={handleCancelReplace}>
            Cancel
          </button>
        </div>
      )}

      {report && (
        <>
          <ValidationReport report={report} />
          <button
            type="button"
            onClick={handleRunAllocation}
            disabled={!report.canAllocate || runAllocation.isPending}
          >
            {runAllocation.isPending ? 'Running…' : 'Run allocation'}
          </button>
          {runAllocation.isError && <p role="alert">{runAllocation.error.message}</p>}
        </>
      )}

      {runResult && (
        <section aria-labelledby="run-result-heading">
          <h2 id="run-result-heading">Allocation run</h2>
          <p>
            {runResult.summary.placed} placed &middot; {runResult.summary.suggested} suggested
            &middot; {runResult.summary.unplaced} unplaced &middot;{' '}
            {runResult.summary.openDecisions} open decisions.
          </p>
          <Link to={`/terms/${termId}`}>View dashboard</Link>
        </section>
      )}
    </main>
  );
}
