import { useMemo, useState } from 'react';
import { FlagChip } from './FlagChip.jsx';
import { ReasonCell } from './ReasonCell.jsx';

const STATUS_LABELS = {
  placed: 'Placed',
  suggested: 'Suggested',
  unplaced: 'Unplaced',
  excluded: 'Excluded',
  waitlisted: 'Waitlisted',
};

/** E4-S2-T2/T3: id, type, shift, choice rank, status, flags, reason — searchable and filterable. */
export function ApplicantTable({ placements }) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  const statuses = useMemo(
    () => Array.from(new Set(placements.map((p) => p.status))).sort(),
    [placements],
  );

  const filtered = placements.filter((p) => {
    if (statusFilter !== 'all' && p.status !== statusFilter) return false;
    if (search && !p.appId.toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  });

  return (
    <div>
      <div className="table-controls">
        <div>
          <label htmlFor="applicant-search">Search by applicant ID</label>
          <input
            id="applicant-search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </div>
        <div>
          <label htmlFor="status-filter">Status</label>
          <select
            id="status-filter"
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value)}
          >
            <option value="all">All statuses</option>
            {statuses.map((status) => (
              <option key={status} value={status}>
                {STATUS_LABELS[status] ?? status}
              </option>
            ))}
          </select>
        </div>
      </div>

      <table>
        <caption className="visually-hidden">Applicants placed in this lot</caption>
        <thead>
          <tr>
            <th scope="col">ID</th>
            <th scope="col">Type</th>
            <th scope="col">Shift</th>
            <th scope="col">Choice</th>
            <th scope="col">Status</th>
            <th scope="col">Flags</th>
            <th scope="col">Reason</th>
          </tr>
        </thead>
        <tbody>
          {filtered.map((placement) => (
            <tr
              key={placement.appId}
              className={placement.status === 'suggested' ? 'row-suggested' : undefined}
            >
              <td>{placement.appId}</td>
              <td>{placement.type}</td>
              <td>{placement.shift}</td>
              <td>{placement.choiceRank ?? '—'}</td>
              <td>
                {STATUS_LABELS[placement.status] ?? placement.status}
                {placement.status === 'suggested' && ' (pending review)'}
              </td>
              <td>
                {placement.flags.map((flag) => (
                  <FlagChip key={flag} flag={flag} />
                ))}
              </td>
              <td>
                <ReasonCell reason={placement.reason} label={placement.appId} />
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
  );
}
