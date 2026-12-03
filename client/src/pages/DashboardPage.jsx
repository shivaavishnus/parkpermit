import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useCreateTerm } from '../api/terms.js';
import { Icon } from '../components/Icon.jsx';
import { PageHeader } from '../components/PageState.jsx';

/**
 * Landing page after sign-in (E1-S1-T3): start a term, then hand off to its upload screen.
 * There is no "list terms" API yet, so this page only creates terms.
 */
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
    </main>
  );
}
