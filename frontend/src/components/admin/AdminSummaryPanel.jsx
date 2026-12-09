import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiRequest } from '../../services/api';
import UrgencyBadge from '../UrgencyBadge';
import StatusBadge from '../StatusBadge';
import VerifiedBadge from '../VerifiedBadge';

function Stat({ label, value, hint, onClick }) {
  const body = (
    <>
      <div className="fs-3 fw-bold">{value}</div>
      <div className="small text-muted">{label}</div>
      {hint && <div className="small text-muted fst-italic">{hint}</div>}
    </>
  );
  return (
    <div className="col-6 col-md-4 col-xl-3">
      {onClick ? (
        <button type="button" onClick={onClick} className="card shadow-sm border-0 p-3 h-100 w-100 text-start">
          {body}
        </button>
      ) : (
        <div className="card shadow-sm border-0 p-3 h-100">{body}</div>
      )}
    </div>
  );
}

/** GET /api/admin/dashboard: basic administrative activity summary. */
export default function AdminSummaryPanel({ onNavigate }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    apiRequest('/api/admin/dashboard')
      .then(setData)
      .catch((err) => setError(err.message || 'Could not load the summary.'));
  }, []);

  if (error) return <div className="alert alert-danger" role="alert">{error}</div>;
  if (!data) {
    return (
      <div className="text-center py-5">
        <div className="spinner-border text-primary" role="status">
          <span className="visually-hidden">Loading summary...</span>
        </div>
      </div>
    );
  }

  const s = data.summary;
  return (
    <>
      <h2 className="h5 fw-bold mb-3">Rescue activity</h2>
      <div className="row g-3 mb-4">
        <Stat label="Total reports" value={s.reports_total} onClick={() => onNavigate('reports')} />
        <Stat label="Active" value={s.reports_active} />
        <Stat label="In progress" value={s.reports_in_progress} />
        <Stat label="Resolved" value={s.reports_resolved} />
        <Stat label="Open critical cases" value={s.reports_open_critical} />
        <Stat label="Awaiting verification" value={s.reports_awaiting_review} onClick={() => onNavigate('reports')} />
        <Stat label="Verified" value={s.reports_verified} />
        <Stat label="Hidden by moderators" value={s.reports_hidden} onClick={() => onNavigate('reports')} />
      </div>

      <h2 className="h5 fw-bold mb-3">Platform</h2>
      <div className="row g-3 mb-4">
        <Stat label="Registered users" value={s.users_total} hint={`${s.admins_total} admin${s.admins_total === 1 ? '' : 's'}`} />
        <Stat label="Help offers" value={s.offers_total} />
        <Stat label="Vet clinics" value={s.clinics_total} onClick={() => onNavigate('clinics')} />
        <Stat label="Published guides" value={s.articles_published} hint={`${s.articles_draft} draft${s.articles_draft === 1 ? '' : 's'}`} onClick={() => onNavigate('articles')} />
        <Stat label="Pet profiles" value={s.pets_total} />
      </div>

      <h2 className="h5 fw-bold mb-3">Latest reports</h2>
      <div className="list-group shadow-sm">
        {data.recentReports.length === 0 && <div className="list-group-item text-muted">No reports yet.</div>}
        {data.recentReports.map((r) => (
          <Link key={r.id} to={`/reports/${r.id}`} className="list-group-item list-group-item-action">
            <div className="d-flex justify-content-between flex-wrap gap-2">
              <span className="fw-semibold">
                {r.animal_type} · {r.report_type} · {r.location}
                {r.is_hidden && <span className="badge bg-danger ms-2">Hidden</span>}
              </span>
              <span className="d-flex gap-1 flex-wrap">
                <UrgencyBadge urgency={r.urgency} />
                <StatusBadge status={r.status} />
                <VerifiedBadge status={r.verification_status} />
              </span>
            </div>
            <div className="small text-muted">
              {r.reporter_name} · {new Date(r.created_at).toLocaleString()}
            </div>
          </Link>
        ))}
      </div>
    </>
  );
}
