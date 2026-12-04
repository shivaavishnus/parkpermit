import { Link } from 'react-router-dom';
import { useMemo, useRef, useState } from 'react';
import { SHIFT_LABELS, STATUS_LABELS, TYPE_LABELS, ordinal } from '../lib/labels.js';
import { FLAG_INFO, FlagChip } from './FlagChip.jsx';
import { Icon } from './Icon.jsx';
import { MoveDialog } from './MoveDialog.jsx';
import { ReasonCell } from './ReasonCell.jsx';
import { Badge } from './StatusBadge.jsx';

const PAGE_SIZE = 25;

function StatusCell({ placement }) {
  if (placement.status === 'suggested') {
    return <span className="badge badge-outline">Suggested (pending review)</span>;
  }
  const tone = placement.status === 'placed' ? 'ok' : 'neutral';
  return <Badge tone={tone}>{STATUS_LABELS[placement.status] ?? placement.status}</Badge>;
}

const unique = (values) => Array.from(new Set(values.filter(Boolean))).sort();

/** E4-S2-T2/T3, E6: id, type, shift, choice, status, flags, reason, move — searchable, filterable, paged. */
export function ApplicantTable({ termId, placements, readOnly = false }) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [shiftFilter, setShiftFilter] = useState('all');
  const [flagFilter, setFlagFilter] = useState('all');
  const [page, setPage] = useState(0);
  const [moveTarget, setMoveTarget] = useState(null);
  const moveTriggerRef = useRef(null);

  function openMove(event, placement) {
    moveTriggerRef.current = event.currentTarget;
    setMoveTarget(placement);
  }

  const statuses = useMemo(() => unique(placements.map((p) => p.status)), [placements]);
  const shifts = useMemo(() => unique(placements.map((p) => p.shift)), [placements]);
  const flags = useMemo(() => unique(placements.flatMap((p) => p.flags ?? [])), [placements]);

  const filtered = placements.filter((p) => {
    if (statusFilter !== 'all' && p.status !== statusFilter) return false;
    if (shiftFilter !== 'all' && p.shift !== shiftFilter) return false;
    if (flagFilter !== 'all' && !(p.flags ?? []).includes(flagFilter)) return false;
    if (search && !p.appId.toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  });

  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const current = Math.min(page, pages - 1);
  const visible = filtered.slice(current * PAGE_SIZE, (current + 1) * PAGE_SIZE);
  const resetPage = (setter) => (event) => {
    setter(event.target.value);
    setPage(0);
  };

  return (
    <div>
      <div className="toolbar">
        <div className="field field-search">
          <label htmlFor="applicant-search">Search by applicant ID</label>
          <input
            id="applicant-search"
            className="input"
            placeholder="e.g. APP-0021"
            value={search}
            onChange={resetPage(setSearch)}
          />
        </div>
        <div className="field">
          <label htmlFor="status-filter">Status</label>
          <select
            id="status-filter"
            className="select"
            value={statusFilter}
            onChange={resetPage(setStatusFilter)}
          >
            <option value="all">All statuses</option>
            {statuses.map((status) => (
              <option key={status} value={status}>
                {STATUS_LABELS[status] ?? status}
              </option>
            ))}
          </select>
        </div>
        {shifts.length > 1 && (
          <div className="field">
            <label htmlFor="shift-filter">Shift</label>
            <select
              id="shift-filter"
              className="select"
              value={shiftFilter}
              onChange={resetPage(setShiftFilter)}
            >
              <option value="all">All shifts</option>
              {shifts.map((shift) => (
                <option key={shift} value={shift}>
                  {SHIFT_LABELS[shift] ?? shift}
                </option>
              ))}
            </select>
          </div>
        )}
        {flags.length > 0 && (
          <div className="field">
            <label htmlFor="flag-filter">Flag</label>
            <select
              id="flag-filter"
              className="select"
              value={flagFilter}
              onChange={resetPage(setFlagFilter)}
            >
              <option value="all">All flags</option>
              {flags.map((flag) => (
                <option key={flag} value={flag}>
                  {FLAG_INFO[flag]?.label ?? flag}
                </option>
              ))}
            </select>
          </div>
        )}
        <p className="toolbar-count" aria-live="polite">
          Showing {visible.length} of {filtered.length} applicant{filtered.length === 1 ? '' : 's'}
        </p>
      </div>

      <div className="table-wrap">
        <table>
          <caption className="visually-hidden">Applicants placed in this lot</caption>
          <thead>
            <tr>
              <th scope="col">Applicant</th>
              <th scope="col">Shift</th>
              <th scope="col">Choice</th>
              <th scope="col">Status</th>
              <th scope="col">Flags</th>
              <th scope="col" className="col-reason">
                Reason
              </th>
              <th scope="col">
                <span className="visually-hidden">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {visible.map((placement) => (
              <tr
                key={placement.appId}
                className={placement.status === 'suggested' ? 'row-suggested' : undefined}
              >
                <td className="col-nowrap">
                  <Link className="mono" to={`/applicants/${placement.appId}`}>
                    {placement.appId}
                  </Link>
                  <br />
                  <span className="muted">{TYPE_LABELS[placement.type] ?? placement.type}</span>
                </td>
                <td className="col-nowrap">
                  {placement.vehicle && (
                    <Icon
                      name={placement.vehicle === 'bike' ? 'bike' : 'car'}
                      title={placement.vehicle}
                    />
                  )}{' '}
                  {SHIFT_LABELS[placement.shift] ?? placement.shift}
                </td>
                <td className="tabular">{ordinal(placement.choiceRank)}</td>
                <td className="col-status">
                  <StatusCell placement={placement} />
                  {placement.bayType === 'accessible' && (
                    <Badge tone="brand" icon="accessible">
                      Accessible bay
                    </Badge>
                  )}
                </td>
                <td>
                  {placement.flags.length === 0 && <span className="muted">—</span>}
                  {placement.flags.map((flag) => (
                    <FlagChip key={flag} flag={flag} />
                  ))}
                </td>
                <td className="col-reason">
                  <ReasonCell reason={placement.reason} label={placement.appId} />
                </td>
                <td>
                  {termId && !readOnly && placement.status !== 'excluded' && (
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      aria-label={`Move ${placement.appId}`}
                      onClick={(event) => openMove(event, placement)}
                    >
                      Move
                    </button>
                  )}
                </td>
              </tr>
            ))}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={7}>No applicants match your search and filters.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {pages > 1 && (
        <nav className="pager" aria-label="Applicant table pages">
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setPage(current - 1)}
            disabled={current === 0}
          >
            Previous
          </button>
          <span className="tabular">
            Page {current + 1} of {pages}
          </span>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setPage(current + 1)}
            disabled={current >= pages - 1}
          >
            Next
          </button>
        </nav>
      )}

      {moveTarget && (
        <MoveDialog
          termId={termId}
          placement={moveTarget}
          triggerRef={moveTriggerRef}
          onClose={() => setMoveTarget(null)}
        />
      )}
    </div>
  );
}
