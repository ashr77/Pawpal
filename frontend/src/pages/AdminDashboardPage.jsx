import { useSearchParams } from 'react-router-dom';
import AdminSummaryPanel from '../components/admin/AdminSummaryPanel';
import AdminReportsPanel from '../components/admin/AdminReportsPanel';
import AdminClinicsPanel from '../components/admin/AdminClinicsPanel';
import AdminArticlesPanel from '../components/admin/AdminArticlesPanel';

const TABS = [
  { key: 'summary', label: 'Summary' },
  { key: 'reports', label: 'Rescue Reports' },
  { key: 'clinics', label: 'Vet Clinics' },
  { key: 'articles', label: 'Care Guides' },
];

/** Phase 4 administrator dashboard (route guarded by AdminRoute; APIs guarded by requireAdmin). */
export default function AdminDashboardPage() {
  const [params, setParams] = useSearchParams();
  const tab = TABS.some((t) => t.key === params.get('tab')) ? params.get('tab') : 'summary';
  const go = (key) => setParams(key === 'summary' ? {} : { tab: key });

  return (
    <div className="my-4">
      <div className="mb-3">
        <h1 className="h2 fw-bold mb-1">🛡️ Admin Dashboard</h1>
        <p className="text-muted small mb-0">
          Verify and moderate rescue reports, maintain the veterinary directory and publish care guides.
        </p>
      </div>

      <ul className="nav nav-tabs mb-4 flex-nowrap overflow-auto" role="tablist">
        {TABS.map((t) => (
          <li className="nav-item" role="presentation" key={t.key}>
            <button
              type="button"
              role="tab"
              id={`admin-tab-${t.key}`}
              aria-selected={tab === t.key}
              aria-controls={`admin-panel-${t.key}`}
              className={`nav-link text-nowrap ${tab === t.key ? 'active fw-semibold' : ''}`}
              onClick={() => go(t.key)}
            >
              {t.label}
            </button>
          </li>
        ))}
      </ul>

      <div role="tabpanel" id={`admin-panel-${tab}`} aria-labelledby={`admin-tab-${tab}`}>
        {tab === 'summary' && <AdminSummaryPanel onNavigate={go} />}
        {tab === 'reports' && <AdminReportsPanel />}
        {tab === 'clinics' && <AdminClinicsPanel />}
        {tab === 'articles' && <AdminArticlesPanel />}
      </div>
    </div>
  );
}
