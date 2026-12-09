import { Link } from 'react-router-dom';

export default function ClinicCard({ clinic }) {
  // Services can be comma-separated string
  const serviceList = clinic.services
    ? clinic.services.split(',').map((s) => s.trim()).filter(Boolean)
    : [];

  return (
    <div className="col-md-6 col-lg-4 mb-4">
      <div className="card h-100 shadow-sm border-0 position-relative hover-shadow transition-all">
        <div className="card-body d-flex flex-column">
          {/* Header & Badges */}
          <div className="d-flex justify-content-between align-items-start mb-2">
            <span className="badge bg-primary-subtle text-primary border border-primary-subtle px-2 py-1">
              📍 {clinic.area}
            </span>
            {clinic.emergency_available ? (
              <span className="badge bg-danger text-white px-2 py-1">
                🚨 24/7 Emergency
              </span>
            ) : (
              <span className="badge bg-light text-muted border px-2 py-1">
                🕒 Standard Hours
              </span>
            )}
          </div>

          <h5 className="card-title fw-bold text-dark mb-1">
            <Link to={`/clinics/${clinic.id}`} className="text-decoration-none text-dark hover-primary">
              {clinic.name}
            </Link>
          </h5>

          <p className="text-muted small mb-2 text-truncate-2">
            {clinic.address}
          </p>

          <div className="small mb-3 text-secondary">
            <div>
              <strong>Opening Hours:</strong>{' '}
              {clinic.opening_hours || <span className="fst-italic">Not available</span>}
            </div>
            {clinic.approximate_cost && (
              <div>
                <strong>Est. Consultation:</strong> <span className="text-success fw-semibold">{clinic.approximate_cost}</span>
              </div>
            )}
          </div>

          {/* Services Tags */}
          <div className="mb-3 flex-grow-1">
            <div className="text-muted small fw-semibold mb-1">Services:</div>
            <div className="d-flex flex-wrap gap-1">
              {serviceList.slice(0, 4).map((service, idx) => (
                <span key={idx} className="badge bg-light text-dark border small fw-normal">
                  {service}
                </span>
              ))}
              {serviceList.length > 4 && (
                <span className="badge bg-light text-muted border small fw-normal">
                  +{serviceList.length - 4} more
                </span>
              )}
            </div>
          </div>

          {/* Action Row */}
          <div className="pt-3 border-top mt-auto d-flex justify-content-between align-items-center">
            <a
              href={`tel:${clinic.phone}`}
              className="btn btn-outline-success btn-sm fw-semibold d-flex align-items-center gap-1"
            >
              📞 <span>Call: {clinic.phone}</span>
            </a>
            <Link to={`/clinics/${clinic.id}`} className="btn btn-outline-primary btn-sm">
              Details &rarr;
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
