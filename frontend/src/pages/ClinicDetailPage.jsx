import { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { apiRequest } from '../services/api';

export default function ClinicDetailPage() {
  const { id } = useParams();
  const [clinic, setClinic] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    setLoading(true);
    apiRequest(`/api/clinics/${id}`)
      .then((data) => setClinic(data.clinic))
      .catch((err) => setError(err.message || 'Failed to load clinic details.'))
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) {
    return (
      <div className="text-center py-5">
        <div className="spinner-border text-primary" role="status"></div>
        <p className="mt-2 text-muted">Loading veterinary clinic profile...</p>
      </div>
    );
  }

  if (error || !clinic) {
    return (
      <div className="alert alert-danger my-4">
        <h5>Clinic Not Found</h5>
        <p>{error || 'The requested veterinary facility could not be located.'}</p>
        <Link to="/clinics" className="btn btn-outline-danger btn-sm">
          &larr; Back to Vet Directory
        </Link>
      </div>
    );
  }

  const serviceList = clinic.services
    ? clinic.services.split(',').map((s) => s.trim()).filter(Boolean)
    : [];

  return (
    <div>
      {/* Breadcrumb Navigation */}
      <nav aria-label="breadcrumb" className="mb-3">
        <ol className="breadcrumb">
          <li className="breadcrumb-item"><Link to="/clinics">Vet Directory</Link></li>
          <li className="breadcrumb-item active" aria-current="page">{clinic.name}</li>
        </ol>
      </nav>

      {/* Main Clinic Card */}
      <div className="card shadow-sm border-0 mb-4 overflow-hidden">
        <div className="card-header bg-dark text-white p-4">
          <div className="d-flex justify-content-between align-items-start flex-wrap gap-2">
            <div>
              <span className="badge bg-warning text-dark mb-2 fw-semibold">
                📍 {clinic.area}, Dhaka
              </span>
              <h2 className="fw-bold mb-1">{clinic.name}</h2>
              <p className="text-white-50 mb-0">
                {clinic.address}
              </p>
            </div>
            <div>
              {clinic.emergency_available ? (
                <span className="badge bg-danger fs-6 px-3 py-2">
                  🚨 24/7 Emergency Available
                </span>
              ) : (
                <span className="badge bg-secondary fs-6 px-3 py-2">
                  🕒 Standard Operating Hours
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="card-body p-4">
          <div className="row g-4">
            {/* Quick Contact & Info Box */}
            <div className="col-md-5">
              <div className="p-4 bg-light rounded-3 border h-100">
                <h5 className="fw-bold mb-3 border-bottom pb-2">📞 Direct Contact & Hours</h5>

                <div className="mb-3">
                  <span className="text-muted small d-block">Phone / Emergency Hotline:</span>
                  <a
                    href={`tel:${clinic.phone}`}
                    className="btn btn-success fw-bold mt-1 d-inline-flex align-items-center gap-2"
                  >
                    <span>📞 Call {clinic.phone}</span>
                  </a>
                </div>

                {/* FR-13: optional fields are shown as "Not available" instead of being hidden or guessed. */}
                <div className="mb-3">
                  <span className="text-muted small d-block">Operating Schedule:</span>
                  {clinic.opening_hours ? (
                    <strong className="text-dark">{clinic.opening_hours}</strong>
                  ) : (
                    <span className="text-muted fst-italic">Not available</span>
                  )}
                </div>

                <div className="mb-3">
                  <span className="text-muted small d-block">Approximate Consultation Fee:</span>
                  {clinic.approximate_cost ? (
                    <strong className="text-success fs-5">{clinic.approximate_cost}</strong>
                  ) : (
                    <span className="text-muted fst-italic">Not available</span>
                  )}
                </div>

                <div className="pt-3 border-top mt-auto">
                  <span className="text-muted small d-block mb-1">Location Details:</span>
                  <p className="text-secondary small mb-0">{clinic.address}</p>
                </div>
              </div>
            </div>

            {/* Medical Services Provided */}
            <div className="col-md-7">
              <h5 className="fw-bold mb-3 border-bottom pb-2">🩺 Available Veterinary Services</h5>
              <p className="text-muted small mb-3">
                This facility provides the following professional medical, surgical, and preventative services:
              </p>

              <div className="row g-2 mb-4">
                {serviceList.length === 0 && (
                  <div className="col-12 text-muted fst-italic">Not available</div>
                )}
                {serviceList.map((service, index) => (
                  <div key={index} className="col-sm-6">
                    <div className="p-2 border rounded bg-white shadow-xs d-flex align-items-center gap-2">
                      <span className="text-success">✔</span>
                      <span className="fw-semibold small">{service}</span>
                    </div>
                  </div>
                ))}
              </div>

              {clinic.emergency_available && (
                <div className="alert alert-danger d-flex align-items-center gap-3">
                  <span style={{ fontSize: '1.8rem' }}>🚨</span>
                  <div className="small">
                    <strong>Critical Emergency Notice:</strong> This facility is designated for round-the-clock emergency care. In life-threatening emergencies, please call ahead at <strong>{clinic.phone}</strong> while en route.
                  </div>
                </div>
              )}

              <div className="d-flex gap-2 mt-4">
                <Link to="/clinics" className="btn btn-outline-secondary">
                  &larr; Back to Clinic Directory
                </Link>
                <Link to="/reports/new" className="btn btn-outline-warning text-dark fw-semibold">
                  🚨 Report Stray / Injured Animal
                </Link>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
