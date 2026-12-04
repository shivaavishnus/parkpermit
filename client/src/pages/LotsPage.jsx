import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useLots, useUpdateLot } from '../api/history.js';
import { useTerm } from '../api/terms.js';
import { Icon } from '../components/Icon.jsx';
import { ErrorState, LoadingState, PageHeader } from '../components/PageState.jsx';

const KEYS = ['total', 'accessible', 'visitor', 'reserved'];

function LotEditor({ termId, lot, onDone }) {
  const update = useUpdateLot(termId);
  const [form, setForm] = useState({
    name: lot.name,
    car: Object.fromEntries(KEYS.map((k) => [k, lot.car[k]])),
    bike: Object.fromEntries(KEYS.map((k) => [k, lot.bike[k]])),
    note: '',
  });
  const setPool = (pool, key, value) =>
    setForm((f) => ({ ...f, [pool]: { ...f[pool], [key]: value } }));

  function submit(event) {
    event.preventDefault();
    const num = (pool) => Object.fromEntries(KEYS.map((k) => [k, Number(form[pool][k])]));
    update.mutate(
      {
        lotId: lot.lotId,
        name: form.name,
        car: num('car'),
        bike: num('bike'),
        ...(form.note.trim() ? { note: form.note.trim() } : {}),
      },
      { onSuccess: onDone },
    );
  }

  return (
    <form className="card stack" onSubmit={submit} aria-label={`Edit ${lot.name}`}>
      <div className="field">
        <label htmlFor={`name-${lot.lotId}`}>Name</label>
        <input
          id={`name-${lot.lotId}`}
          className="input"
          value={form.name}
          onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
          required
        />
      </div>
      {['car', 'bike'].map((pool) => (
        <fieldset key={pool} className="lot-edit-grid">
          <legend>{pool === 'car' ? 'Car bays' : 'Bike bays'}</legend>
          {KEYS.map((k) => (
            <div className="field" key={k}>
              <label htmlFor={`${pool}-${k}-${lot.lotId}`}>{k}</label>
              <input
                id={`${pool}-${k}-${lot.lotId}`}
                className="input"
                type="number"
                min="0"
                step="1"
                required
                value={form[pool][k]}
                onChange={(e) => setPool(pool, k, e.target.value)}
              />
            </div>
          ))}
        </fieldset>
      ))}
      <div className="field">
        <label htmlFor={`note-${lot.lotId}`}>Note for the audit log (optional)</label>
        <input
          id={`note-${lot.lotId}`}
          className="input"
          value={form.note}
          onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))}
        />
      </div>
      {update.isError && (
        <p role="alert" className="alert alert-error">
          <Icon name="x-circle" />
          <span>{update.error.message}</span>
        </p>
      )}
      <div className="form-actions" style={{ marginTop: 0 }}>
        <button type="submit" className="btn btn-primary" disabled={update.isPending}>
          {update.isPending ? 'Saving…' : 'Save lot'}
        </button>
        <button type="button" className="btn btn-secondary" onClick={onDone}>
          Cancel
        </button>
      </div>
    </form>
  );
}

/** E10-S4: the term's lots, edited in the app (no lots.csv needed after the first term). */
export function LotsPage() {
  const { termId } = useParams();
  const { data, isLoading, isError, error } = useLots(termId);
  const { data: term } = useTerm(termId);
  const [editing, setEditing] = useState(null);
  const readOnly = term?.status === 'finalized';

  return (
    <main>
      <PageHeader
        eyebrow="Term setup"
        title="Lots"
        sub="General capacity = total − accessible − visitor − reserved. Edits are audited."
      />
      {data?.lotsChangedAt && term?.status === 'allocated' && (
        <div className="banner tone-risk" role="status">
          <Icon name="alert-triangle" />
          <span>Lots changed after the last run. Re-run the allocation to use them.</span>
          <Link className="btn btn-secondary btn-sm" to={`/terms/${termId}/upload`}>
            Re-run
          </Link>
        </div>
      )}
      {isLoading && <LoadingState message="Loading lots…" />}
      {isError && <ErrorState message={error.message} />}
      {data && !data.items.length && (
        <p className="muted">
          No lots yet. <Link to={`/terms/${termId}/upload`}>Upload lots.csv</Link> or start the term
          from a previous one.
        </p>
      )}
      {data && data.items.length > 0 && (
        <div className="table-wrap">
          <table>
            <caption className="visually-hidden">Lots and bays per pool</caption>
            <thead>
              <tr>
                <th scope="col">Lot</th>
                <th scope="col">Block</th>
                <th scope="col">Car bays (general)</th>
                <th scope="col">Car accessible / visitor / reserved</th>
                <th scope="col">Bike bays (general)</th>
                <th scope="col">Bike accessible / visitor / reserved</th>
                <th scope="col">
                  <span className="visually-hidden">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((lot) => (
                <tr key={lot.lotId}>
                  <th scope="row">{lot.name}</th>
                  <td>{lot.block}</td>
                  <td>
                    {lot.car.total} ({lot.car.general})
                  </td>
                  <td>
                    {lot.car.accessible} / {lot.car.visitor} / {lot.car.reserved}
                  </td>
                  <td>
                    {lot.bike.total} ({lot.bike.general})
                  </td>
                  <td>
                    {lot.bike.accessible} / {lot.bike.visitor} / {lot.bike.reserved}
                  </td>
                  <td>
                    {!readOnly && (
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => setEditing(lot.lotId)}
                        aria-label={`Edit ${lot.name}`}
                      >
                        Edit
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {editing && data && (
        <div className="section">
          <LotEditor
            key={editing}
            termId={termId}
            lot={data.items.find((l) => l.lotId === editing)}
            onDone={() => setEditing(null)}
          />
        </div>
      )}
      {readOnly && (
        <p className="field-hint section">
          <Icon name="lock" /> This term is finalized and read-only.
        </p>
      )}
    </main>
  );
}
