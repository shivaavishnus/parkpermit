import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useCreateTerm, useTerms } from '../api/terms.js';
import { Icon } from '../components/Icon.jsx';
import { PageHeader } from '../components/PageState.jsx';

const STATUS_TEXT = {
  draft: 'Draft — no data yet',
  uploaded: 'Data uploaded — ready to run',
  allocated: 'Proposal in review',
  finalized: 'Finalized — read-only',
};

/** Every term saved in the database, so the admin can return to any of them. */
function SavedTerms() {
  const { data, isLoading, isError, error } = useTerms();
  if (isLoading) return <p className="muted">Loading saved terms…</p>;
  if (isError) {
    return (
      <p role="alert" className="alert alert-error">
        <Icon name="x-circle" />
        <span>{error.message}</span>
      </p>
    );
  }
  if (!data.items.length) return <p className="muted">No terms saved yet.</p>;
  return (
    <div className="table-wrap">
      <table>
        <caption className="visually-hidden">Saved terms</caption>
        <thead>
          <tr>
            <th scope="col">Term</th>
            <th scope="col">Status</th>
            <th scope="col">Applicants</th>
          </tr>
        </thead>
        <tbody>
          {data.items.map((term) => (
            <tr key={term.id}>
              <td>
                <Link
                  to={term.status === 'draft' ? `/terms/${term.id}/upload` : `/terms/${term.id}`}
                >
                  {term.name}
                </Link>
              </td>
              <td>
                {term.status === 'finalized' && <Icon name="lock" />}{' '}
                {STATUS_TEXT[term.status] ?? term.status}
              </td>
              <td>{term.uploadSummary?.applicants ?? '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Landing page after sign-in (E1-S1-T3): saved terms, or start a new one and upload its data. */
export function DashboardPage() {
  const [name, setName] = useState('');
  const createTerm = useCreateTerm();
  const navigate = useNavigate();

  function handleSubmit(event) {
    event.preventDefault();
    createTerm.mutate({ name }, { onSuccess: (term) => navigate(`/terms/${term.id}/upload`) });
  }

  return (
    <main>
      <PageHeader
        eyebrow="Semester allocation"
        title="Start a term"
        sub="Each term is one semester of permit applications, allocated across the five lots."
      />
      <div className="hero">
        <form className="card stack" onSubmit={handleSubmit}>
          <div className="field">
            <label htmlFor="term-name">Term name</label>
            <input
              id="term-name"
              className="input"
              placeholder="e.g. Spring 2027"
              required
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
            <span className="field-hint">
              You can upload data and re-run the allocation any time before finalizing.
            </span>
          </div>
          {createTerm.isError && (
            <p role="alert" className="alert alert-error">
              <Icon name="x-circle" />
              <span>{createTerm.error.message}</span>
            </p>
          )}
          <div>
            <button
              type="submit"
              className="btn btn-primary btn-lg"
              disabled={createTerm.isPending}
            >
              <Icon name="plus" />
              {createTerm.isPending ? 'Creating…' : 'Create term'}
            </button>
          </div>
        </form>

        <section className="card" aria-labelledby="how-heading">
          <h2 id="how-heading" className="card-title">
            How a term works
          </h2>
          <ol className="steps-list">
            <li>
              <span>
                <strong>Upload</strong>
                <span className="muted">
                  applications.csv and lots.csv; issues are flagged, never silently fixed.
                </span>
              </span>
            </li>
            <li>
              <span>
                <strong>Review the proposal</strong>
                <span className="muted">
                  Peak occupancy per shift, accessibility, and a reason for every outcome.
                </span>
              </span>
            </li>
            <li>
              <span>
                <strong>Decide and adjust</strong>
                <span className="muted">
                  Resolve flagged applicants and move people with live capacity checks.
                </span>
              </span>
            </li>
            <li>
              <span>
                <strong>Approve each lot</strong>
                <span className="muted">Nothing is final until you approve and finalize.</span>
              </span>
            </li>
          </ol>
        </section>
      </div>

      <section className="section" aria-labelledby="saved-heading">
        <div className="section-head">
          <h2 id="saved-heading">Saved terms</h2>
          <span className="muted">Everything here is stored in the database</span>
        </div>
        <SavedTerms />
      </section>
    </main>
  );
}
