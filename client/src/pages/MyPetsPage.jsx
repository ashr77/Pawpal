import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiRequest } from '../services/api';
import PetCard from '../components/PetCard';
import RemindersWidget from '../components/RemindersWidget';

export default function MyPetsPage() {
  const [pets, setPets] = useState([]);
  const [reminders, setReminders] = useState([]);
  const [summary, setSummary] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionMsg, setActionMsg] = useState('');

  const loadData = async () => {
    setLoading(true);
    setError('');
    try {
      const [petsData, remindersData] = await Promise.all([
        apiRequest('/api/pets'),
        apiRequest('/api/reminders'),
      ]);
      setPets(petsData.pets || []);
      setReminders(remindersData.reminders || []);
      setSummary(remindersData.summary || {});
    } catch (err) {
      console.error('Failed to load pets data:', err);
      setError(err.message || 'Failed to load your pet profiles.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleDeletePet = async (petId, petName) => {
    if (!window.confirm(`Are you sure you want to delete ${petName}? This will also delete all health records associated with this pet.`)) {
      return;
    }

    try {
      await apiRequest(`/api/pets/${petId}`, { method: 'DELETE' });
      setActionMsg(`${petName} was successfully removed.`);
      // Refresh list and reminders
      loadData();
    } catch (err) {
      setError(err.message || 'Failed to delete pet profile.');
    }
  };

  return (
    <div>
      {/* Header Row */}
      <div className="d-flex justify-content-between align-items-center mb-4 flex-wrap gap-2">
        <div>
          <h2 className="fw-bold mb-1">🐾 My Pets Dashboard</h2>
          <p className="text-muted mb-0">
            Manage your companion profiles, track vital vaccinations, and keep medical schedules on time.
          </p>
        </div>
        <div className="d-flex gap-2">
          <Link to="/clinics" className="btn btn-outline-primary fw-semibold">
            🏥 Find Vet Clinic
          </Link>
          <Link to="/pets/new" className="btn btn-warning fw-bold px-3">
            + Add New Pet
          </Link>
        </div>
      </div>

      {actionMsg && (
        <div className="alert alert-success alert-dismissible fade show" role="alert">
          {actionMsg}
          <button type="button" className="btn-close" onClick={() => setActionMsg('')}></button>
        </div>
      )}

      {error && <div className="alert alert-danger">{error}</div>}

      {/* Health Reminders Engine Widget */}
      <RemindersWidget reminders={reminders} summary={summary} loading={loading} />

      {/* Pet Profiles Section */}
      <div className="mb-4">
        <div className="d-flex justify-content-between align-items-center mb-3">
          <h4 className="fw-bold mb-0">Registered Pets ({pets.length})</h4>
        </div>

        {loading ? (
          <div className="text-center py-5">
            <div className="spinner-border text-warning" role="status"></div>
            <p className="mt-2 text-muted">Loading your companion profiles...</p>
          </div>
        ) : pets.length === 0 ? (
          <div className="card shadow-sm border-0 text-center p-5 bg-light">
            <div className="fs-1 mb-3">🐶 🐱</div>
            <h4 className="fw-bold">No pets registered yet</h4>
            <p className="text-muted mx-auto col-md-6 mb-4">
              Add your cats, dogs, or other pets to record their medical history, set vaccination reminders, and keep their emergency care organized.
            </p>
            <div>
              <Link to="/pets/new" className="btn btn-warning btn-lg fw-bold px-4">
                + Add Your First Pet
              </Link>
            </div>
          </div>
        ) : (
          <div className="row g-4">
            {pets.map((pet) => (
              <PetCard key={pet.id} pet={pet} onDelete={handleDeletePet} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
