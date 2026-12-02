import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useCreateTerm } from '../api/terms.js';

/**
 * Landing page after sign-in (E1-S1-T3). The full proposal dashboard is E4; for now this
 * only starts a term and hands off to its upload screen, since there's no "list terms" API yet.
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
      <h1>Start a term</h1>
      <form onSubmit={handleSubmit}>
        <label htmlFor="term-name">Term name</label>
        <input
          id="term-name"
          required
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
        {createTerm.isError && <p role="alert">{createTerm.error.message}</p>}
        <button type="submit" disabled={createTerm.isPending}>
          {createTerm.isPending ? 'Creating…' : 'Create term'}
        </button>
      </form>
    </main>
  );
}
