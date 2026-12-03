import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { isNoAllocationError, useAllocation } from '../api/allocation.js';
import { Icon } from '../components/Icon.jsx';
import {
  ErrorState,
  LoadingState,
  NoAllocationState,
  PageHeader,
} from '../components/PageState.jsx';
import { StatusBadge } from '../components/StatusBadge.jsx';
import { WINDOWS } from '../lib/labels.js';
import { STATUS, pctLabel, ratio, windowStatus } from '../lib/status.js';

const COLS = 6;
const TILE = 22;
const GAP = 5;
const STEP = TILE + GAP;
const PLATE_W = COLS * STEP + 20;
const SLOTS = [
  { x: 30, y: 150 },
  { x: 225, y: 70 },
  { x: 420, y: 150 },
  { x: 615, y: 70 },
  { x: 810, y: 150 },
];

/**
 * Pure mapping from a pool and window to bay tiles: general bays filled up to the window's
 * load (extra "overflow" tiles if load exceeds capacity) and accessible bays, which never
 * change with the shift because they are not shift-shared.
 */
export function poolToTiles(pool, windowKey) {
  const cap = pool?.generalCap ?? 0;
  const load = pool?.load?.[windowKey] ?? 0;
  const general = Array.from({ length: Math.max(cap, load) }, (_, i) => ({
    kind: i >= cap ? 'overflow' : i < load ? 'used' : 'free',
  }));
  const accessible = Array.from({ length: pool?.accessibleCap ?? 0 }, (_, i) => ({
    kind: i < (pool?.accessibleUsed ?? 0) ? 'acc-used' : 'acc-free',
  }));
  return { general, accessible, load, cap, status: windowStatus(load, cap) };
}

const FILL = {
  used: { ok: 'var(--ok-fill)', risk: 'var(--risk-fill)', over: 'var(--over-fill)' },
  free: 'var(--track)',
  overflow: 'url(#hatch)',
  'acc-used': 'var(--primary)',
  'acc-free': 'var(--surface)',
};

function LotPlate({ lot, pool, windowKey, slot, selected, onSelect }) {
  const t = poolToTiles(pool, windowKey);
  const generalRows = Math.max(1, Math.ceil(t.general.length / COLS));
  const plateH = 52 + generalRows * STEP + (t.accessible.length ? STEP + 10 : 0) + 8;
  return (
    <g
      className={`lot-hit${selected ? ' selected' : ''}`}
      transform={`translate(${slot.x} ${slot.y})`}
      onClick={() => onSelect(lot.lotId)}
    >
      {/* Building */}
      <rect x={PLATE_W / 2 - 40} y={-58} width={80} height={46} rx={8} fill="var(--brand)" />
      <text
        x={PLATE_W / 2}
        y={-28}
        textAnchor="middle"
        fill="#ffffff"
        fontWeight="900"
        fontSize="20"
      >
        {lot.block}
      </text>
      <line
        x1={PLATE_W / 2}
        y1={-12}
        x2={PLATE_W / 2}
        y2={0}
        stroke="var(--muted)"
        strokeDasharray="3 3"
      />
      {/* Plate */}
      <rect
        className="lot-plate"
        width={PLATE_W}
        height={plateH}
        rx={14}
        fill="var(--surface)"
        stroke="var(--line)"
        strokeWidth="1.5"
        filter="url(#soft)"
      />
      <text x={12} y={22} fontSize="13" fontWeight="800" fill="var(--ink)">
        {lot.name}
      </text>
      <text x={12} y={40} fontSize="12" fill={`var(--${t.status})`} fontWeight="700">
        {t.load}/{t.cap} · {pctLabel(ratio(t.load, t.cap))}
      </text>
      {t.general.map((tile, i) => (
        <rect
          key={`g${i}`}
          className="tile"
          x={10 + (i % COLS) * STEP}
          y={50 + Math.floor(i / COLS) * STEP}
          width={TILE}
          height={TILE}
          rx={4}
          fill={tile.kind === 'used' ? FILL.used[t.status] : FILL[tile.kind]}
          stroke={tile.kind === 'overflow' ? 'var(--over)' : 'none'}
        />
      ))}
      {t.accessible.map((tile, i) => {
        const x = 10 + i * STEP;
        const y = 50 + generalRows * STEP + 10;
        return (
          <g key={`a${i}`}>
            <rect
              x={x}
              y={y}
              width={TILE}
              height={TILE}
              rx={4}
              fill={FILL[tile.kind]}
              stroke="var(--primary)"
              strokeWidth="1.5"
            />
            <text
              x={x + TILE / 2}
              y={y + 16}
              textAnchor="middle"
              fontSize="13"
              fill={tile.kind === 'acc-used' ? 'var(--on-primary)' : 'var(--primary)'}
            >
              ♿
            </text>
          </g>
        );
      })}
    </g>
  );
}

/**
 * Campus view: a 2D map of the five lots whose bays fill per shift window, so shift sharing is
 * visible (UAT-3). The SVG is decorative (aria-hidden); the lot list and the table carry the
 * same information for keyboard and screen-reader users. Also the fallback for a future WebGL
 * 3D view (see the 3d-campus-view skill).
 */
export function CampusPage() {
  const { termId } = useParams();
  const { data, isLoading, isError, error } = useAllocation(termId);
  const [vehicle, setVehicle] = useState('car');
  const [windowIndex, setWindowIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [showTable, setShowTable] = useState(false);
  const [selected, setSelected] = useState(null);

  useEffect(() => {
    if (!playing) return undefined;
    const id = setInterval(() => setWindowIndex((i) => (i + 1) % WINDOWS.length), 1600);
    return () => clearInterval(id);
  }, [playing]);

  const lots = useMemo(
    () => (data ? Object.values(data.lots).sort((a, b) => a.lotId.localeCompare(b.lotId)) : []),
    [data],
  );

  if (isLoading) {
    return (
      <main>
        <LoadingState message="Loading the campus view…" />
      </main>
    );
  }
  if (isError) {
    return (
      <main>
        <PageHeader eyebrow="Campus view" title="Campus view" />
        {isNoAllocationError(error) ? (
          <NoAllocationState termId={termId} />
        ) : (
          <ErrorState message={error.message} />
        )}
      </main>
    );
  }

  const win = WINDOWS[windowIndex];
  // Map height follows the tallest lot (more rows when a pool is over capacity).
  const maxRows = Math.max(
    1,
    ...lots.map((l) => {
      const p = l[vehicle];
      const tiles = Math.max(p?.generalCap ?? 0, ...Object.values(p?.load ?? { x: 0 }));
      return Math.ceil(tiles / COLS);
    }),
  );
  const mapHeight = Math.max(...SLOTS.map((sl) => sl.y)) + 52 + maxRows * STEP + STEP + 40;
  const current = lots.find((l) => l.lotId === selected) ?? null;

  return (
    <main>
      <PageHeader
        eyebrow="Campus view"
        title="How bays are shared across shifts"
        sub="Each square is a general bay; ♿ squares are accessible bays, which are never shift-shared. Step through the shifts to see bays reused."
      />

      <div className="campus-controls">
        <div className="segmented" role="group" aria-label="Vehicle">
          {['car', 'bike'].map((v) => (
            <button
              key={v}
              type="button"
              aria-pressed={vehicle === v}
              onClick={() => setVehicle(v)}
            >
              <Icon name={v} /> {v === 'car' ? 'Cars' : 'Bikes'}
            </button>
          ))}
        </div>
        <div className="segmented" role="group" aria-label="Shift window">
          {WINDOWS.map((w, i) => (
            <button
              key={w.key}
              type="button"
              aria-pressed={windowIndex === i}
              onClick={() => {
                setPlaying(false);
                setWindowIndex(i);
              }}
            >
              {w.name} <span className="muted">{w.hours}</span>
            </button>
          ))}
        </div>
        <button
          type="button"
          className="btn btn-secondary"
          onClick={() => setPlaying((p) => !p)}
          aria-pressed={playing}
        >
          <Icon name={playing ? 'pause' : 'play'} />
          {playing ? 'Pause' : 'Play shifts'}
        </button>
        <button
          type="button"
          className="btn btn-ghost"
          onClick={() => setShowTable((s) => !s)}
          aria-pressed={showTable}
        >
          <Icon name="table" />
          {showTable ? 'Hide table' : 'Show as table'}
        </button>
        <p className="muted" aria-live="polite" style={{ fontSize: 'var(--text-sm)' }}>
          Showing {vehicle === 'car' ? 'cars' : 'bikes'}, {win.long}.
        </p>
      </div>

      <div className="campus">
        <div className="campus-map">
          <svg viewBox={`0 0 1030 ${mapHeight}`} aria-hidden="true" focusable="false">
            <defs>
              <pattern
                id="hatch"
                width="6"
                height="6"
                patternUnits="userSpaceOnUse"
                patternTransform="rotate(45)"
              >
                <rect width="6" height="6" fill="var(--over-fill)" />
                <line x1="0" y1="0" x2="0" y2="6" stroke="#ffffff" strokeWidth="2" opacity="0.5" />
              </pattern>
              <filter id="soft" x="-10%" y="-10%" width="120%" height="130%">
                <feDropShadow
                  dx="0"
                  dy="4"
                  stdDeviation="6"
                  floodColor="#0d4f52"
                  floodOpacity="0.12"
                />
              </filter>
            </defs>
            <path
              d="M0 40 C 200 10, 320 60, 520 30 S 860 10, 1030 40"
              fill="none"
              stroke="var(--track)"
              strokeWidth="18"
              strokeLinecap="round"
            />
            {lots.map((lot, i) => (
              <LotPlate
                key={lot.lotId}
                lot={lot}
                pool={lot[vehicle]}
                windowKey={win.key}
                slot={SLOTS[i % SLOTS.length]}
                selected={selected === lot.lotId}
                onSelect={setSelected}
              />
            ))}
          </svg>
          <ul className="campus-legend">
            <li>
              <span className="swatch" style={{ background: 'var(--ok-fill)' }} /> Occupied, within
              capacity
            </li>
            <li>
              <span className="swatch" style={{ background: 'var(--risk-fill)' }} /> Occupied, near
              capacity (≥ 90%)
            </li>
            <li>
              <span className="swatch" style={{ background: 'var(--over-fill)' }} /> Over capacity
              (hatched extra bays)
            </li>
            <li>
              <span className="swatch" style={{ background: 'var(--track)' }} /> Free bay
            </li>
            <li>
              <span className="swatch" style={{ border: '1.5px solid var(--primary)' }} /> ♿
              Accessible bay
            </li>
          </ul>
        </div>

        <div className="stack">
          <h2 className="visually-hidden">Lots</h2>
          <ul className="campus-list">
            {lots.map((lot) => {
              const pool = lot[vehicle];
              const load = pool?.load?.[win.key] ?? 0;
              const cap = pool?.generalCap ?? 0;
              const st = windowStatus(load, cap);
              return (
                <li key={lot.lotId}>
                  <button
                    type="button"
                    className={`campus-lot-btn tone-${st}`}
                    aria-pressed={selected === lot.lotId}
                    onClick={() => setSelected(lot.lotId)}
                  >
                    <span className="row">
                      <strong>{lot.name}</strong>
                      <span className="tabular">
                        {load}/{cap} · {pctLabel(ratio(load, cap))}
                      </span>
                    </span>
                    <span className="row muted">
                      <span>
                        <Icon name={STATUS[st].icon} /> {STATUS[st].label}
                      </span>
                      <span>
                        ♿ {pool?.accessibleUsed ?? 0}/{pool?.accessibleCap ?? 0}
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          {current && (
            <section className="card" aria-labelledby="campus-selected">
              <h3 id="campus-selected" className="card-title">
                {current.name}
              </h3>
              <p className="muted" style={{ marginBottom: 'var(--space-3)' }}>
                {current[vehicle]?.permits ?? 0} {vehicle} permits share{' '}
                {current[vehicle]?.generalCap ?? 0} general bays across shifts.
              </p>
              <p className="field-hint" style={{ marginBottom: 'var(--space-1)' }}>
                Busiest shift
              </p>
              <StatusBadge
                status={current[vehicle]?.over ? 'over' : current[vehicle]?.risk ? 'risk' : 'ok'}
              />
              <p style={{ marginTop: 'var(--space-3)' }}>
                <Link
                  className="btn btn-primary btn-sm"
                  to={`/terms/${termId}/lots/${current.lotId}`}
                >
                  Open lot
                  <Icon name="arrow-right" />
                </Link>
              </p>
            </section>
          )}
        </div>
      </div>

      {showTable && (
        <div className="table-wrap section">
          <table>
            <caption className="visually-hidden">
              {vehicle === 'car' ? 'Car' : 'Bike'} occupancy by lot and shift window
            </caption>
            <thead>
              <tr>
                <th scope="col">Lot</th>
                {WINDOWS.map((w) => (
                  <th key={w.key} scope="col">
                    {w.long}
                  </th>
                ))}
                <th scope="col">Accessible bays</th>
              </tr>
            </thead>
            <tbody>
              {lots.map((lot) => {
                const pool = lot[vehicle];
                return (
                  <tr key={lot.lotId}>
                    <th scope="row">{lot.name}</th>
                    {WINDOWS.map((w) => {
                      const load = pool?.load?.[w.key] ?? 0;
                      const cap = pool?.generalCap ?? 0;
                      return (
                        <td key={w.key} className="tabular">
                          {load} / {cap} · {pctLabel(ratio(load, cap))} (
                          {STATUS[windowStatus(load, cap)].label})
                        </td>
                      );
                    })}
                    <td className="tabular">
                      {pool?.accessibleUsed ?? 0} / {pool?.accessibleCap ?? 0} used
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </main>
  );
}
