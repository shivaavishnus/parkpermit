import { Link, useParams } from 'react-router-dom';
import { useLotDetail } from '../api/allocation.js';
import { AccessibilityPanel } from '../components/AccessibilityPanel.jsx';
import { ApplicantTable } from '../components/ApplicantTable.jsx';
import { OccupancyBars } from '../components/OccupancyBars.jsx';

/** E4-S2, E4-S3, E4-S4: occupancy by shift, accessibility confirmation, applicant table. */
export function LotDetailPage() {
  const { termId, lotId } = useParams();
  const { data, isLoading, isError, error } = useLotDetail(termId, lotId);

  if (isLoading) {
    return (
      <main>
        <p role="status">Loading lot detail…</p>
      </main>
    );
  }

  if (isError) {
    return (
      <main>
        <p role="alert">{error.message}</p>
      </main>
    );
  }

  const { lot, occupancy, approval, accessibility, placements } = data;

  return (
    <main>
      <p>
        <Link to={`/terms/${termId}`}>&larr; Back to dashboard</Link>
      </p>
      <h1>{lot.name}</h1>
      <p>{approval?.approved ? '✓ Approved' : 'Not approved'}</p>

      {occupancy ? (
        <>
          <OccupancyBars label="Car" pool={occupancy.car} />
          <OccupancyBars label="Bike" pool={occupancy.bike} />
          <AccessibilityPanel occupancy={occupancy} accessibility={accessibility} />
        </>
      ) : (
        <p>No allocation has been run for this term yet.</p>
      )}

      <h2>Applicants</h2>
      <ApplicantTable termId={termId} placements={placements} />
    </main>
  );
}
