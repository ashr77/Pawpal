import { Link } from 'react-router-dom';
import { ageFrom } from '../utils/dates';

// Shared helper: age from a YYYY-MM-DD birth date without time-zone shifts.
const calculateAge = (dobString) => ageFrom(dobString);

export default function PetCard({ pet, onDelete }) {
  const ageDisplay = calculateAge(pet.date_of_birth);

  return (
    <div className="col-md-6 col-lg-4 mb-4">
      <div className="card h-100 shadow-sm border-0 position-relative hover-shadow transition-all">
        {/* Pet Image or Placeholder */}
        <div style={{ height: '200px', backgroundColor: 'var(--pp-blush-100)', overflow: 'hidden' }} className="rounded-top position-relative">
          {pet.image_url ? (
            <img
              src={pet.image_url}
              alt={pet.name}
              className="w-100 h-100"
              style={{ objectFit: 'cover' }}
              onError={(e) => {
                e.target.style.display = 'none';
                e.target.nextSibling.style.display = 'flex';
              }}
            />
          ) : null}
          <div
            className="w-100 h-100 d-flex flex-column align-items-center justify-content-center text-muted"
            style={{ display: pet.image_url ? 'none' : 'flex' }}
          >
            <span style={{ fontSize: '3.5rem' }}>
              {pet.animal_type.toLowerCase() === 'cat' ? '🐱' : pet.animal_type.toLowerCase() === 'dog' ? '🐶' : '🐾'}
            </span>
          </div>
          <span className="badge bg-dark position-absolute top-0 end-0 m-2 opacity-75">
            {pet.animal_type}
          </span>
        </div>

        {/* Card Body */}
        <div className="card-body d-flex flex-column">
          <div className="d-flex justify-content-between align-items-start mb-2">
            <h4 className="card-title fw-bold mb-0 text-truncate text-capitalize">{pet.name}</h4>
            {pet.gender && (
              <span className="badge bg-light text-dark border">
                {pet.gender === 'Male' ? '♂ Male' : pet.gender === 'Female' ? '♀ Female' : pet.gender}
              </span>
            )}
          </div>

          <div className="text-muted small mb-3">
            <div><strong>Breed:</strong> {pet.breed || 'Not specified'}</div>
            <div><strong>Age:</strong> {ageDisplay}</div>
            {pet.health_records_count !== undefined && (
              <div className="mt-1">
                <span className="badge bg-secondary-subtle text-secondary border">
                  📋 {pet.health_records_count} health record{pet.health_records_count === 1 ? '' : 's'}
                </span>
              </div>
            )}
          </div>

          {pet.additional_information && (
            <p className="card-text text-muted small text-truncate-2 flex-grow-1">
              {pet.additional_information}
            </p>
          )}

          {/* Action Footer */}
          <div className="pt-3 border-top mt-auto d-flex gap-2">
            <Link to={`/pets/${pet.id}`} className="btn btn-warning btn-sm fw-semibold flex-grow-1">
              🩺 View Records
            </Link>
            <Link to={`/pets/${pet.id}/edit`} className="btn btn-outline-secondary btn-sm" title="Edit Pet">
              ✏️
            </Link>
            {onDelete && (
              <button
                onClick={() => onDelete(pet.id, pet.name)}
                className="btn btn-outline-danger btn-sm"
                title="Delete Pet Profile"
              >
                🗑️
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
