import { Link } from 'react-router-dom';

function worstPoolStatus(lot) {
  if (lot.car.over || lot.bike.over) return { word: 'Over capacity', icon: '✕' };
  if (lot.car.risk || lot.bike.risk) return { word: 'Near capacity', icon: '⚠' };
  return { word: 'Within capacity', icon: '✓' };
}

/** E4-S1-T2: one card per lot — permits, worst-window peak, accessibility, approval. */
export function LotCard({ termId, lot, accessibilityOk }) {
  const { word, icon } = worstPoolStatus(lot);

  return (
    <li className="lot-card">
      <h3>
        <Link to={`/terms/${termId}/lots/${lot.lotId}`}>{lot.name}</Link>
      </h3>
      <p>
        Car permits: {lot.car.permits} &middot; Bike permits: {lot.bike.permits}
      </p>
      <p>
        {icon} {word}
      </p>
      <p>{accessibilityOk ? '✓ Accessibility confirmed' : '⚠ Accessibility needs attention'}</p>
      <p>{lot.approval.approved ? '✓ Approved' : 'Not approved'}</p>
    </li>
  );
}
