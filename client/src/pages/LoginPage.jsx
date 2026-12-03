import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useLogin } from '../api/auth.js';
import { Icon } from '../components/Icon.jsx';

/** Decorative mini lots: shows bays filling across shifts. Hidden from AT. */
const ART_LOTS = [
  { name: 'A', on: 8 },
  { name: 'B', on: 7 },
  { name: 'C', on: 5 },
  { name: 'D', on: 3 },
  { name: 'E', on: 4 },
];

/** E1-S1-T3: email/password form; the server returns one generic message either way. */
export function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const login = useLogin();
  const navigate = useNavigate();
  const location = useLocation();

  function handleSubmit(event) {
    event.preventDefault();
    login.mutate(
      { email, password },
      { onSuccess: () => navigate(location.state?.from?.pathname ?? '/', { replace: true }) },
    );
  }

  return (
    <div className="auth">
      <div className="auth-art" aria-hidden="true">
        <div className="brand">
          <span className="brand-mark">P</span>
          ParkPermit
        </div>
        <div className="stack">
          <h2>Fair permits, every bay explained.</h2>
          <p>
            Turn applications and lot capacity into a proposal you can check, adjust and defend —
            with accessible bays protected and shift sharing made visible.
          </p>
        </div>
        <div className="auth-lots">
          {ART_LOTS.map((lot) => (
            <div key={lot.name} className="auth-lot">
              <div className="auth-lot-grid">
                {Array.from({ length: 9 }, (_, i) => (
                  <span key={i} className={i === 0 ? 'acc' : i <= lot.on ? 'on' : undefined} />
                ))}
              </div>
              Lot {lot.name}
            </div>
          ))}
        </div>
      </div>

      <main className="auth-form-col">
        <div className="auth-card">
          <div className="stack" style={{ gap: 'var(--space-1)' }}>
            <span className="eyebrow">Parking administration</span>
            <h1>Sign in</h1>
            <p className="muted">Use the administrator account for this campus.</p>
          </div>
          <form onSubmit={handleSubmit}>
            <div className="field">
              <label htmlFor="email">Email</label>
              <input
                id="email"
                className="input"
                type="email"
                autoComplete="username"
                required
                value={email}
                onChange={(event) => setEmail(event.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="password">Password</label>
              <input
                id="password"
                className="input"
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(event) => setPassword(event.target.value)}
              />
            </div>
            {login.isError && (
              <p role="alert" className="alert alert-error">
                <Icon name="x-circle" />
                <span>{login.error.message}</span>
              </p>
            )}
            <button type="submit" className="btn btn-primary btn-lg" disabled={login.isPending}>
              {login.isPending ? 'Signing in…' : 'Sign in'}
            </button>
          </form>
          <p className="field-hint">Synthetic data only. Every permit decision stays with you.</p>
        </div>
      </main>
    </div>
  );
}
