import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiRequest } from '../../services/api';
import UrgencyBadge from '../UrgencyBadge';
import StatusBadge from '../StatusBadge';
import VerifiedBadge from '../VerifiedBadge';

/** FR-18 moderation + outline 2.7 verification of rescue reports. */
export default function AdminReportsPanel() {
  const [reports, setReports] = useState([]);
  const [counts, setCounts] = useState({ total: 0, hidden: 0 });
  const [visibility, setVisibility] = useState('all');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);
  const [flash, setFlash] = useState(null);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      const q = new URLSearchParams({ visibility });
      if (search.trim()) q.set('search', search.trim());
      const d = await apiRequest(`/api/admin/reports?${q.toString()}`);
      setReports(d.reports);
      setCounts(d.counts);
    } catch (err) {
      setFlash({ type: 'danger', text: err.message });
    } finally {
      setLoading(false);
    }
  }, [visibility, search]);

  useEffect(() => {
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
  }, [load]);

  const act = async (report, path, body, confirmText) => {
    if (confirmText && !window.confirm(confirmText)) return;
    try {
      setBusyId(report.id);
      const res = await apiRequest(`/api/admin/reports/${report.id}/${path}`, {
        method: 'PATCH',
        body: JSON.stringify(body || {}),
      });
      setFlash({ type: 'success', text: res.message });
      await load();
    } catch (err) {
      setFlash({ type: 'danger', text: err.message || 'Action failed.' });
    } finally {
      setBusyId(null);
    }
  };

  const hide = (r) => {
    if (!window.confirm(`Hide the report at "${r.location}" from public view? Its contents, timeline and offers are kept, and it can be restored.`)) return;
    const reason = window.prompt('Optional: reason for hiding (visible to administrators only)', '');
    if (reason === null) return; // Cancel aborts the hide
    act(r, 'hide', { reason });
  };

  return (
    <>
      {flash && (
        <div className={`alert alert-${flash.type} alert-dismissible`} role="status">
          {flash.text}
          <button type="button" className="btn-close" aria-label="Close" onClick={() => setFlash(null)}></button>
        </div>
      )}

      <div className="card shadow-sm border-0 p-3 mb-3">
        <div className="row g-2 align-items-end">
          <div className="col-md-6">
            <label htmlFor="admin-report-search" className="form-label small fw-semibold text-muted mb-1">Search</label>
            <input
              id="admin-report-search"
              type="search"
              className="form-control"
              placeholder="Location, description, animal or reporter"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <div className="col-md-4">
            <label htmlFor="admin-report-visibility" className="form-label small fw-semibold text-muted mb-1">Visibility</label>
            <select id="admin-report-visibility" className="form-select" value={visibility} onChange={(e) => setVisibility(e.target.value)}>
              <option value="all">All reports ({counts.total})</option>
              <option value="visible">Public only</option>
              <option value="hidden">Hidden only ({counts.hidden})</option>
            </select>
          </div>
        </div>
      </div>

      {loading ? (
        <div className="text-center py-4">
          <div className="spinner-border text-primary" role="status">
            <span className="visually-hidden">Loading reports...</span>
          </div>
        </div>
      ) : reports.length === 0 ? (
        <div className="text-center text-muted py-4 bg-white rounded shadow-sm" role="status">No reports match.</div>
      ) : (
        <div className="d-flex flex-column gap-3">
          {reports.map((r) => (
            <div key={r.id} className={`card shadow-sm border-0 p-3 ${r.is_hidden ? 'border-start border-4 border-danger' : ''}`}>
              <div className="d-flex justify-content-between flex-wrap gap-2 mb-2">
                <div>
                  <span className="badge bg-light text-dark border me-2">{r.animal_type} • {r.report_type}</span>
                  <Link to={`/reports/${r.id}`} className="fw-bold">{r.location}</Link>
                  {r.is_hidden && <span className="badge bg-danger ms-2">Hidden</span>}
                </div>
                <div className="d-flex gap-1 flex-wrap">
                  <UrgencyBadge urgency={r.urgency} />
                  <StatusBadge status={r.status} />
                  <VerifiedBadge status={r.verification_status} />
                </div>
              </div>
              <p className="small text-muted mb-2">{r.description.length > 180 ? `${r.description.slice(0, 180)}…` : r.description}</p>
              <div className="small text-muted mb-2">
                Reported by {r.reporter_name} · {new Date(r.created_at).toLocaleString()} · {r.offers_count} offer{r.offers_count === 1 ? '' : 's'}
                {r.is_hidden && (
                  <div className="text-danger">
                    Hidden {r.hidden_at ? new Date(r.hidden_at).toLocaleString() : ''}
                    {r.hidden_by_name ? ` by ${r.hidden_by_name}` : ''}
                    {r.hidden_reason ? ` — “${r.hidden_reason}”` : ''}
                  </div>
                )}
              </div>
              <div className="d-flex gap-2 flex-wrap">
                {r.verification_status === 'Verified' ? (
                  <button type="button" className="btn btn-sm btn-outline-secondary" disabled={busyId === r.id}
                    onClick={() => act(r, 'verification', { verification_status: 'Unverified' })}>
                    Mark Unverified
                  </button>
                ) : (
                  <button type="button" className="btn btn-sm btn-success" disabled={busyId === r.id}
                    onClick={() => act(r, 'verification', { verification_status: 'Verified' })}>
                    ✔ Verify
                  </button>
                )}
                {r.is_hidden ? (
                  <button type="button" className="btn btn-sm btn-outline-primary" disabled={busyId === r.id}
                    onClick={() => act(r, 'restore', null, 'Restore this report to public view?')}>
                    Restore
                  </button>
                ) : (
                  <button type="button" className="btn btn-sm btn-outline-danger" disabled={busyId === r.id} onClick={() => hide(r)}>
                    Hide
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
