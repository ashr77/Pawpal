import { useEffect, useState } from 'react';
import { apiRequest } from '../services/api';
import ClinicCard from '../components/ClinicCard';

export default function ClinicsDirectoryPage() {
  const [clinics, setClinics] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Filter states
  const [search, setSearch] = useState('');
  const [area, setArea] = useState('');
  const [emergencyOnly, setEmergencyOnly] = useState(false);
  const [resetCount, setResetCount] = useState(0); // bumps to re-fetch after clearing filters
  // Area options come from the directory itself, so clinics added by admins in new areas are filterable.
  const [areaOptions, setAreaOptions] = useState([]);

  useEffect(() => {
    apiRequest('/api/clinics')
      .then((d) => setAreaOptions([...new Set((d.clinics || []).map((c) => c.area).filter(Boolean))].sort()))
      .catch(() => setAreaOptions([]));
  }, []);

  const fetchClinics = async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.append('search', search.trim());
      if (area) params.append('area', area);
      if (emergencyOnly) params.append('emergency', 'true');

      const url = `/api/clinics${params.toString() ? `?${params.toString()}` : ''}`;
      const data = await apiRequest(url);
      setClinics(data.clinics || []);
    } catch (err) {
      console.error('Failed to fetch clinics:', err);
      setError(err.message || 'Failed to load veterinary clinics.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchClinics();
  }, [area, emergencyOnly, resetCount]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    fetchClinics();
  };

  const handleClearFilters = () => {
    setSearch('');
    setArea('');
    setEmergencyOnly(false);
    setResetCount((c) => c + 1);
  };

  return (
    <div>
      {/* Hero / Header */}
      <div className="bg-light p-4 p-md-5 rounded-3 mb-4 border">
        <div className="d-flex align-items-center gap-2 mb-2">
          <span style={{ fontSize: '2.2rem' }}>🏥</span>
          <h2 className="fw-bold mb-0">Veterinary Clinic Directory</h2>
        </div>
        <p className="lead text-muted mb-4">
          Discover trusted animal hospitals, emergency trauma facilities, and pet clinics across Dhaka.
        </p>

        {/* Filter Controls Form */}
        <form onSubmit={handleSearchSubmit}>
          <div className="row g-3 align-items-center">
            {/* Search Input */}
            <div className="col-md-5">
              <div className="input-group">
                <span className="input-group-text bg-white">🔍</span>
                <input
                  type="text"
                  className="form-control"
                  aria-label="Search clinics by name or service"
                  placeholder="Search by clinic name, service (e.g. Surgery, X-Ray)..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
            </div>

            {/* Area Filter */}
            <div className="col-md-3">
              <select
                className="form-select"
                aria-label="Filter clinics by area"
                value={area}
                onChange={(e) => setArea(e.target.value)}
              >
                <option value="">All Areas in Dhaka</option>
                {areaOptions.map((a) => (
                  <option key={a} value={a}>{a}</option>
                ))}
              </select>
            </div>

            {/* Emergency Checkbox */}
            <div className="col-md-2">
              <div className="form-check">
                <input
                  type="checkbox"
                  id="emergencyCheck"
                  className="form-check-input"
                  checked={emergencyOnly}
                  onChange={(e) => setEmergencyOnly(e.target.checked)}
                />
                <label htmlFor="emergencyCheck" className="form-check-label fw-semibold text-danger">
                  🚨 24/7 Only
                </label>
              </div>
            </div>

            {/* Search & Reset Buttons */}
            <div className="col-md-2 d-flex gap-2">
              <button type="submit" className="btn btn-warning fw-bold flex-grow-1">
                Filter
              </button>
              {(search || area || emergencyOnly) && (
                <button
                  type="button"
                  className="btn btn-outline-secondary"
                  onClick={handleClearFilters}
                  title="Reset Filters"
                >
                  ✕
                </button>
              )}
            </div>
          </div>
        </form>
      </div>

      {error && <div className="alert alert-danger">{error}</div>}

      {/* Directory Results */}
      <div>
        <div className="d-flex justify-content-between align-items-center mb-3">
          <h4 className="fw-bold mb-0">
            Available Clinics ({clinics.length})
          </h4>
          {emergencyOnly && (
            <span className="badge bg-danger py-2 px-3">
              Filtered for 24/7 Emergency Care
            </span>
          )}
        </div>

        {loading ? (
          <div className="text-center py-5">
            <div className="spinner-border text-primary" role="status"></div>
            <p className="mt-2 text-muted">Searching veterinary clinics...</p>
          </div>
        ) : clinics.length === 0 ? (
          <div className="card shadow-sm border-0 text-center p-5 bg-light">
            <div className="fs-1 mb-2">🏥</div>
            <h5 className="fw-bold">No veterinary clinics match your criteria</h5>
            <p className="text-muted small">
              Try adjusting your keyword search or selecting "All Areas in Dhaka".
            </p>
            <div>
              <button onClick={handleClearFilters} className="btn btn-outline-primary btn-sm">
                Reset All Filters
              </button>
            </div>
          </div>
        ) : (
          <div className="row g-4">
            {clinics.map((clinic) => (
              <ClinicCard key={clinic.id} clinic={clinic} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
