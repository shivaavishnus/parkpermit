import { useEffect } from 'react';
import { NavLink, Outlet, useLocation, useMatch } from 'react-router-dom';
import { useLogout, useMe } from '../api/auth.js';
import { useAllocation } from '../api/allocation.js';
import { useTerm } from '../api/terms.js';
import { useTheme } from '../lib/theme.js';
import { STATUS, lotStatus } from '../lib/status.js';
import { Icon } from './Icon.jsx';

const TERM_STATUS = {
  draft: 'Draft',
  uploaded: 'Data uploaded',
  allocated: 'Proposed',
  proposed: 'Proposed',
  approved: 'Approved',
  finalized: 'Finalized',
};

/** Term navigation; reads the proposal only once a term is open, for counts and lot states. */
function TermNav({ termId }) {
  const { data } = useAllocation(termId);
  const lots = data ? Object.values(data.lots).sort((a, b) => a.lotId.localeCompare(b.lotId)) : [];
  const open = data?.summary?.openDecisions;
  const base = `/terms/${termId}`;

  return (
    <>
      <div className="nav-section">
        <p className="nav-heading" id="nav-term">
          This term
        </p>
        <ul className="nav-list" aria-labelledby="nav-term">
          <li>
            <NavLink end className="nav-link" to={base}>
              <Icon name="grid" />
              Overview
            </NavLink>
          </li>
          <li>
            <NavLink className="nav-link" to={`${base}/decisions`}>
              <Icon name="inbox" />
              Decisions{' '}
              {open > 0 && (
                <span className="nav-count">
                  {open}
                  <span className="visually-hidden"> open</span>
                </span>
              )}
            </NavLink>
          </li>
          <li>
            <NavLink className="nav-link" to={`${base}/campus`}>
              <Icon name="map" />
              Campus view
            </NavLink>
          </li>
          <li>
            <NavLink className="nav-link" to={`${base}/upload`}>
              <Icon name="upload" />
              Upload data
            </NavLink>
          </li>
          <li>
            <NavLink end className="nav-link" to={`${base}/lots`}>
              <Icon name="parking" />
              Lots
            </NavLink>
          </li>
          <li>
            <NavLink className="nav-link" to={`${base}/carry-over`}>
              <Icon name="inbox" />
              Carry-over
            </NavLink>
          </li>
          <li>
            <NavLink className="nav-link" to={`${base}/audit`}>
              <Icon name="history" />
              Audit log
            </NavLink>
          </li>
        </ul>
      </div>

      {lots.length > 0 && (
        <div className="nav-section">
          <p className="nav-heading" id="nav-lots">
            Lots
          </p>
          <ul className="nav-list" aria-labelledby="nav-lots">
            {lots.map((lot) => {
              const status = lotStatus(lot);
              return (
                <li key={lot.lotId}>
                  <NavLink className="nav-link" to={`${base}/lots/${lot.lotId}`}>
                    <Icon name="parking" />
                    {lot.name}
                    {status !== 'ok' && (
                      <span className="nav-state" title={STATUS[status].label}>
                        <Icon name={STATUS[status].icon} />
                        <span className="visually-hidden">, {STATUS[status].label}</span>
                      </span>
                    )}
                  </NavLink>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </>
  );
}

function TermTitle({ termId }) {
  const { data: term } = useTerm(termId);
  if (!term) return null;
  return (
    <>
      <span>{term.name}</span>
      <span className="badge tone-brand">{TERM_STATUS[term.status] ?? term.status}</span>
    </>
  );
}

/** Signed-in shell: brand sidebar with term navigation, sticky top bar, main content. */
export function AppLayout() {
  const termMatch = useMatch('/terms/:termId/*');
  const termId = termMatch?.params.termId;
  const { data: me } = useMe();
  const logout = useLogout();
  const { theme, toggle } = useTheme();
  const { pathname } = useLocation();

  // Each screen opens at the top; SPA navigation would otherwise keep the old scroll position.
  useEffect(() => {
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
  }, [pathname]);

  return (
    <div className="shell">
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <aside className="sidebar" aria-label="Main navigation">
        <NavLink to="/" className="brand">
          <span className="brand-mark" aria-hidden="true">
            P
          </span>
          ParkPermit
        </NavLink>
        <nav className="nav-section" aria-label="Primary">
          <ul className="nav-list">
            <li>
              <NavLink end className="nav-link" to="/">
                <Icon name="plus" />
                Terms
              </NavLink>
            </li>
            <li>
              <NavLink className="nav-link" to="/history">
                <Icon name="history" />
                History
              </NavLink>
            </li>
            <li>
              <NavLink className="nav-link" to="/data-sources">
                <Icon name="upload" />
                Data sources
              </NavLink>
            </li>
            <li>
              <NavLink className="nav-link" to="/rules">
                <Icon name="file" />
                Campus rules
              </NavLink>
            </li>
          </ul>
        </nav>
        {termId && (
          <nav className="stack" aria-label="Term">
            <TermNav termId={termId} />
          </nav>
        )}
        <p className="sidebar-foot">Synthetic data only · Admin keeps final control</p>
      </aside>

      <div className="main-col">
        <header className="topbar">
          <div className="topbar-title">{termId && <TermTitle termId={termId} />}</div>
          <div className="topbar-actions">
            <button
              type="button"
              className="btn btn-ghost"
              onClick={toggle}
              aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            >
              <Icon name={theme === 'dark' ? 'sun' : 'moon'} />
            </button>
            {me && (
              <>
                <span className="muted" style={{ fontSize: 'var(--text-sm)' }}>
                  {me.email}
                </span>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => logout.mutate()}
                >
                  <Icon name="logout" />
                  Log out
                </button>
              </>
            )}
          </div>
        </header>
        <div className="content" id="main" tabIndex={-1}>
          <Outlet />
        </div>
      </div>
    </div>
  );
}
