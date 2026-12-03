import { Link } from 'react-router-dom';
import { Icon } from './Icon.jsx';

/** Loading placeholder: a visible message for AT plus decorative skeleton lines. */
export function LoadingState({ message }) {
  return (
    <div className="card state">
      <p role="status">{message}</p>
      <span className="skeleton" style={{ width: '60%' }} aria-hidden="true" />
      <span className="skeleton" style={{ width: '90%' }} aria-hidden="true" />
      <span className="skeleton" style={{ width: '75%' }} aria-hidden="true" />
    </div>
  );
}

export function ErrorState({ message }) {
  return (
    <div className="alert alert-error" role="alert">
      <Icon name="x-circle" />
      <span>{message}</span>
    </div>
  );
}

/** Shown when a term has no allocation yet; keeps the "Go to upload" link the flow relies on. */
export function NoAllocationState({ termId }) {
  return (
    <div className="card state state-center">
      <span className="dropzone-icon" aria-hidden="true">
        <Icon name="upload" />
      </span>
      <p>No allocation has been run for this term yet.</p>
      <p className="muted">Upload applications.csv and lots.csv, then run the allocation.</p>
      <Link className="btn btn-primary" to={`/terms/${termId}/upload`}>
        Go to upload
      </Link>
    </div>
  );
}

export function PageHeader({ eyebrow, title, sub, actions, titleId }) {
  return (
    <div className="page-head">
      <div className="page-head-text">
        {eyebrow && <span className="eyebrow">{eyebrow}</span>}
        <h1 id={titleId}>{title}</h1>
        {sub && <p className="page-sub">{sub}</p>}
      </div>
      {actions && <div className="page-actions">{actions}</div>}
    </div>
  );
}
