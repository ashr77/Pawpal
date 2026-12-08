import { useEffect, useState } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { apiRequest } from '../services/api';
import HealthRecordModal from '../components/HealthRecordModal';

function calculateAge(dobString) {
  if (!dobString) return 'Age unknown';
  const birth = new Date(dobString);
  const now = new Date();
  const diffMonths = (now.getFullYear() - birth.getFullYear()) * 12 + (now.getMonth() - birth.getMonth());
  
  if (diffMonths < 1) return 'Less than 1 month';
  if (diffMonths < 12) return `${diffMonths} month${diffMonths > 1 ? 's' : ''} old`;
  const years = Math.floor(diffMonths / 12);
  const remainingMonths = diffMonths % 12;
  return remainingMonths > 0
    ? `${years} yr${years > 1 ? 's' : ''} ${remainingMonths} mo`
    : `${years} year${years > 1 ? 's' : ''} old`;
}

function getDueDateBadge(dueDateString) {
  if (!dueDateString) return null;
  const dueDate = new Date(dueDateString);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  dueDate.setHours(0, 0, 0, 0);

  const diffTime = dueDate.getTime() - today.getTime();
  const diffDays = Math.round(diffTime / (1000 * 60 * 60 * 24));

  if (diffDays < 0) {
    return (
      <span className="badge bg-danger">
        🔴 Overdue by {Math.abs(diffDays)} day{Math.abs(diffDays) === 1 ? '' : 's'}
      </span>
    );
  } else if (diffDays === 0) {
    return <span className="badge bg-success">🟢 Due Today!</span>;
  } else if (diffDays <= 7) {
    return (
      <span className="badge bg-warning text-dark">
        🟡 Due in {diffDays} day{diffDays === 1 ? '' : 's'}
      </span>
    );
  } else {
    return <span className="badge bg-light text-dark border">Due in {diffDays} days</span>;
  }
}

export default function PetDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [pet, setPet] = useState(null);
  const [records, setRecords] = useState([]);
  const [activeTab, setActiveTab] = useState('All');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionMsg, setActionMsg] = useState('');

  // Modal states
  const [modalOpen, setModalOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState(null);

  const loadData = async () => {
    setLoading(true);
    setError('');
    try {
      const [petData, recordsData] = await Promise.all([
        apiRequest(`/api/pets/${id}`),
        apiRequest(`/api/pets/${id}/health-records`),
      ]);
      setPet(petData.pet);
      setRecords(recordsData.records || []);
    } catch (err) {
      console.error('Failed to load pet details:', err);
      setError(err.message || 'Failed to load pet details.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [id]);

  const handleOpenAddModal = () => {
    setEditingRecord(null);
    setModalOpen(true);
  };

  const handleOpenEditModal = (rec) => {
    setEditingRecord(rec);
    setModalOpen(true);
  };

  const handleRecordSubmit = async (formData) => {
    if (editingRecord) {
      await apiRequest(`/api/pets/${id}/health-records/${editingRecord.id}`, {
        method: 'PATCH',
        body: JSON.stringify(formData),
      });
      setActionMsg('Health record updated successfully.');
    } else {
      await apiRequest(`/api/pets/${id}/health-records`, {
        method: 'POST',
        body: JSON.stringify(formData),
      });
      setActionMsg('New health record logged successfully.');
    }
    loadData();
  };

  const handleDeleteRecord = async (recordId, itemName) => {
    if (!window.confirm(`Are you sure you want to delete the record for "${itemName}"?`)) {
      return;
    }
    try {
      await apiRequest(`/api/pets/${id}/health-records/${recordId}`, {
        method: 'DELETE',
      });
      setActionMsg('Health record deleted.');
      loadData();
    } catch (err) {
      setError(err.message || 'Failed to delete health record.');
    }
  };

  const handleDeletePet = async () => {
    if (!window.confirm(`Are you sure you want to delete ${pet.name}'s profile? All health history will be permanently deleted.`)) {
      return;
    }
    try {
      await apiRequest(`/api/pets/${id}`, { method: 'DELETE' });
      navigate('/pets');
    } catch (err) {
      setError(err.message || 'Failed to delete pet.');
    }
  };

  if (loading) {
    return (
      <div className="text-center py-5">
        <div className="spinner-border text-warning" role="status"></div>
        <p className="mt-2 text-muted">Loading pet health records...</p>
      </div>
    );
  }

  if (error || !pet) {
    return (
      <div className="alert alert-danger my-4">
        <h5>Error Accessing Pet Profile</h5>
        <p>{error || 'Pet not found.'}</p>
        <Link to="/pets" className="btn btn-outline-danger btn-sm">
          &larr; Back to My Pets
        </Link>
      </div>
    );
  }

  const filteredRecords = activeTab === 'All'
    ? records
    : records.filter((r) => r.record_category === activeTab);

  const vaccinationCount = records.filter((r) => r.record_category === 'Vaccination').length;
  const medicationCount = records.filter((r) => r.record_category === 'Medication').length;
  const dewormingCount = records.filter((r) => r.record_category === 'Deworming').length;

  return (
    <div>
      {/* Breadcrumb Navigation */}
      <nav aria-label="breadcrumb" className="mb-3">
        <ol className="breadcrumb">
          <li className="breadcrumb-item"><Link to="/pets">My Pets</Link></li>
          <li className="breadcrumb-item active" aria-current="page">{pet.name}</li>
        </ol>
      </nav>

      {actionMsg && (
        <div className="alert alert-success alert-dismissible fade show" role="alert">
          {actionMsg}
          <button type="button" className="btn-close" onClick={() => setActionMsg('')}></button>
        </div>
      )}

      {/* Pet Profile Header Banner */}
      <div className="card shadow-sm border-0 mb-4 overflow-hidden">
        <div className="card-body p-4">
          <div className="row align-items-center g-4">
            {/* Image / Avatar */}
            <div className="col-md-3 text-center">
              <div
                style={{
                  width: '160px',
                  height: '160px',
                  borderRadius: '16px',
                  backgroundColor: 'var(--pp-blush-100)',
                  margin: '0 auto',
                  overflow: 'hidden',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
                className="border shadow-sm"
              >
                {pet.image_url ? (
                  <img
                    src={pet.image_url}
                    alt={pet.name}
                    style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                  />
                ) : (
                  <span style={{ fontSize: '4.5rem' }}>
                    {pet.animal_type.toLowerCase() === 'cat' ? '🐱' : pet.animal_type.toLowerCase() === 'dog' ? '🐶' : '🐾'}
                  </span>
                )}
              </div>
            </div>

            {/* Pet Key Information */}
            <div className="col-md-6">
              <div className="d-flex align-items-center gap-2 mb-1">
                <h2 className="fw-bold mb-0 text-capitalize">{pet.name}</h2>
                <span className="badge bg-dark">{pet.animal_type}</span>
                {pet.gender && (
                  <span className="badge bg-light text-dark border">
                    {pet.gender === 'Male' ? '♂ Male' : pet.gender === 'Female' ? '♀ Female' : pet.gender}
                  </span>
                )}
              </div>
              <p className="text-muted mb-2">
                <strong>Breed:</strong> {pet.breed || 'Not specified'} • <strong>Age:</strong> {calculateAge(pet.date_of_birth)}
                {pet.date_of_birth && ` (DOB: ${pet.date_of_birth.split('T')[0]})`}
              </p>
              {pet.additional_information && (
                <div className="p-3 bg-light rounded text-secondary small mb-0">
                  <strong>Care Notes:</strong> {pet.additional_information}
                </div>
              )}
            </div>

            {/* Actions Column */}
            <div className="col-md-3 text-md-end d-flex flex-column gap-2">
              <button onClick={handleOpenAddModal} className="btn btn-warning fw-bold">
                💉 + Log Health Record
              </button>
              <Link to={`/pets/${pet.id}/edit`} className="btn btn-outline-secondary btn-sm">
                ✏️ Edit Profile
              </Link>
              <button onClick={handleDeletePet} className="btn btn-outline-danger btn-sm">
                🗑️ Delete Profile
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Medical History Section */}
      <div className="card shadow-sm border-0">
        <div className="card-header bg-white py-3 border-bottom d-flex justify-content-between align-items-center flex-wrap gap-2">
          {/* Interactive Filter Tabs */}
          <ul className="nav nav-pills card-header-pills">
            <li className="nav-item">
              <button
                className={`nav-link ${activeTab === 'All' ? 'active bg-dark' : 'text-dark'}`}
                onClick={() => setActiveTab('All')}
              >
                All Records ({records.length})
              </button>
            </li>
            <li className="nav-item">
              <button
                className={`nav-link ${activeTab === 'Vaccination' ? 'active bg-primary' : 'text-dark'}`}
                onClick={() => setActiveTab('Vaccination')}
              >
                💉 Vaccinations ({vaccinationCount})
              </button>
            </li>
            <li className="nav-item">
              <button
                className={`nav-link ${activeTab === 'Medication' ? 'active bg-success' : 'text-dark'}`}
                onClick={() => setActiveTab('Medication')}
              >
                💊 Medications ({medicationCount})
              </button>
            </li>
            <li className="nav-item">
              <button
                className={`nav-link ${activeTab === 'Deworming' ? 'active bg-info text-dark' : 'text-dark'}`}
                onClick={() => setActiveTab('Deworming')}
              >
                🪱 Deworming ({dewormingCount})
              </button>
            </li>
          </ul>

          <button onClick={handleOpenAddModal} className="btn btn-sm btn-outline-warning text-dark fw-semibold">
            + Add Entry
          </button>
        </div>

        <div className="card-body p-0">
          {filteredRecords.length === 0 ? (
            <div className="text-center py-5 text-muted">
              <p className="fs-3 mb-2">📋</p>
              <h6 className="fw-bold">No {activeTab === 'All' ? '' : activeTab.toLowerCase()} records recorded yet</h6>
              <p className="small mb-3">Keep your companion protected by tracking their vaccines, medicines, and deworming.</p>
              <button onClick={handleOpenAddModal} className="btn btn-warning btn-sm fw-semibold">
                + Log First Health Record
              </button>
            </div>
          ) : (
            <div className="table-responsive">
              <table className="table table-hover align-middle mb-0">
                <thead className="table-light">
                  <tr>
                    <th>Category</th>
                    <th>Item / Treatment</th>
                    <th>Administered</th>
                    <th>Next Due Date & Status</th>
                    <th>Notes</th>
                    <th className="text-end">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredRecords.map((rec) => {
                    let catBadgeClass = 'bg-secondary';
                    if (rec.record_category === 'Vaccination') catBadgeClass = 'bg-primary';
                    if (rec.record_category === 'Medication') catBadgeClass = 'bg-success';
                    if (rec.record_category === 'Deworming') catBadgeClass = 'bg-info text-dark';

                    return (
                      <tr key={rec.id}>
                        <td>
                          <span className={`badge ${catBadgeClass} px-2 py-1`}>
                            {rec.record_category}
                          </span>
                        </td>
                        <td className="fw-semibold text-dark">
                          {rec.item_name}
                        </td>
                        <td className="text-muted small">
                          {rec.administered_date ? rec.administered_date.split('T')[0] : '—'}
                        </td>
                        <td>
                          {rec.next_due_date ? (
                            <div className="d-flex align-items-center gap-2">
                              <span className="small fw-semibold">
                                {rec.next_due_date.split('T')[0]}
                              </span>
                              {getDueDateBadge(rec.next_due_date)}
                            </div>
                          ) : (
                            <span className="text-muted small">One-time / Not recurring</span>
                          )}
                        </td>
                        <td className="text-muted small" style={{ maxWidth: '280px' }}>
                          {rec.notes || <span className="fst-italic text-secondary">—</span>}
                        </td>
                        <td className="text-end">
                          <div className="btn-group btn-group-sm">
                            <button
                              onClick={() => handleOpenEditModal(rec)}
                              className="btn btn-outline-secondary"
                              title="Edit Record"
                            >
                              ✏️
                            </button>
                            <button
                              onClick={() => handleDeleteRecord(rec.id, rec.item_name)}
                              className="btn btn-outline-danger"
                              title="Delete Record"
                            >
                              🗑️
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Health Record Modal */}
      <HealthRecordModal
        show={modalOpen}
        onClose={() => setModalOpen(false)}
        onSubmit={handleRecordSubmit}
        initialData={editingRecord}
        petName={pet.name}
      />
    </div>
  );
}
