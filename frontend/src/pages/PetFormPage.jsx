import { useEffect, useState, useRef } from 'react';
import { useNavigate, useParams, Link } from 'react-router-dom';
import { apiRequest } from '../services/api';
import { todayISO } from '../utils/dates';

export default function PetFormPage() {
  const { id } = useParams();
  const isEditMode = Boolean(id);
  const navigate = useNavigate();
  const fileInputRef = useRef(null);

  const [formData, setFormData] = useState({
    name: '',
    animal_type: 'Cat',
    breed: '',
    date_of_birth: '',
    gender: 'Male',
    image_url: '',
    additional_information: '',
  });

  const [uploadMode, setUploadMode] = useState('file'); // 'file' or 'url'
  const [selectedFile, setSelectedFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [statusText, setStatusText] = useState('');

  useEffect(() => {
    if (isEditMode) {
      setLoading(true);
      apiRequest(`/api/pets/${id}`)
        .then((data) => {
          const pet = data.pet;
          setFormData({
            name: pet.name || '',
            animal_type: pet.animal_type || 'Cat',
            breed: pet.breed || '',
            date_of_birth: pet.date_of_birth ? pet.date_of_birth.split('T')[0] : '',
            gender: pet.gender || 'Male',
            image_url: pet.image_url || '',
            additional_information: pet.additional_information || '',
          });
          if (pet.image_url) {
            setPreviewUrl(pet.image_url);
            setUploadMode('url');
          }
        })
        .catch((err) => {
          setError(err.message || 'Failed to load pet profile for editing.');
        })
        .finally(() => setLoading(false));
    }
  }, [id, isEditMode]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleFileChange = (e) => {
    const file = e.target.files[0];
    if (file) {
      if (file.size > 5 * 1024 * 1024) {
        setError('Selected photograph exceeds the 5MB size limit.');
        return;
      }
      setError('');
      setSelectedFile(file);
      setPreviewUrl(URL.createObjectURL(file));
    }
  };

  const handleClearPhoto = () => {
    setSelectedFile(null);
    setPreviewUrl('');
    setFormData((prev) => ({ ...prev, image_url: '' }));
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.name.trim()) {
      setError('Pet name is required.');
      return;
    }
    if (!formData.animal_type.trim()) {
      setError('Animal type is required.');
      return;
    }

    setSubmitting(true);
    setError('');
    setStatusText('Saving pet profile...');

    try {
      let finalImageUrl = formData.image_url;

      // 1. If user selected a local file, upload it directly via POST /api/upload (Multer)
      if (uploadMode === 'file' && selectedFile) {
        setStatusText('Uploading pet photo...');
        const uploadData = new FormData();
        uploadData.append('image', selectedFile);

        const uploadRes = await fetch('/api/upload', {
          method: 'POST',
          body: uploadData,
          credentials: 'include',
        });

        const uploadJson = await uploadRes.json();
        if (!uploadRes.ok) {
          throw new Error(uploadJson.error || 'Failed to upload photo');
        }
        finalImageUrl = uploadJson.imageUrl;
      }

      setStatusText('Saving pet profile details...');
      const payload = {
        ...formData,
        image_url: finalImageUrl,
        date_of_birth: formData.date_of_birth ? formData.date_of_birth : null,
      };

      if (isEditMode) {
        await apiRequest(`/api/pets/${id}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
        navigate(`/pets/${id}`);
      } else {
        const res = await apiRequest('/api/pets', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        navigate(`/pets/${res.pet.id}`);
      }
    } catch (err) {
      console.error('Error saving pet profile:', err);
      setError(err.message || 'Failed to save pet profile.');
    } finally {
      setSubmitting(false);
      setStatusText('');
    }
  };

  if (loading) {
    return (
      <div className="text-center py-5">
        <div className="spinner-border text-warning" role="status"></div>
        <p className="mt-2 text-muted">Loading pet details...</p>
      </div>
    );
  }

  return (
    <div className="row justify-content-center">
      <div className="col-lg-8">
        <div className="card shadow-sm border-0 p-4">
          <div className="d-flex justify-content-between align-items-center mb-3 border-bottom pb-3">
            <div>
              <h3 className="fw-bold mb-0">
                {isEditMode ? '✏️ Edit Pet Profile' : '🐾 Register New Pet'}
              </h3>
              <p className="text-muted small mb-0">
                Maintain accurate records, manage vaccinations, and receive automatic reminders.
              </p>
            </div>
            <Link to={isEditMode ? `/pets/${id}` : '/pets'} className="btn btn-outline-secondary btn-sm">
              &larr; Back
            </Link>
          </div>

          {error && <div className="alert alert-danger">{error}</div>}

          <form onSubmit={handleSubmit}>
            <div className="row g-3">
              {/* Pet Name */}
              <div className="col-md-6">
                <label htmlFor="petform-name" className="form-label fw-semibold">
                  Pet Name <span className="text-danger">*</span>
                </label>
                <input
                  id="petform-name"
                  type="text"
                  name="name"
                  className="form-control"
                  placeholder="e.g. Milo, Bruno, Luna"
                  value={formData.name}
                  onChange={handleChange}
                  required
                />
              </div>

              {/* Animal Type */}
              <div className="col-md-6">
                <label htmlFor="petform-animal-type" className="form-label fw-semibold">
                  Animal Type <span className="text-danger">*</span>
                </label>
                <select
                  id="petform-animal-type"
                  name="animal_type"
                  className="form-select"
                  value={formData.animal_type}
                  onChange={handleChange}
                  required
                >
                  <option value="Cat">Cat 🐱</option>
                  <option value="Dog">Dog 🐶</option>
                  <option value="Bird">Bird 🦜</option>
                  <option value="Rabbit">Rabbit 🐰</option>
                  <option value="Other">Other 🐾</option>
                </select>
              </div>

              {/* Breed */}
              <div className="col-md-6">
                <label htmlFor="petform-breed" className="form-label fw-semibold">Breed / Variety</label>
                <input
                  id="petform-breed"
                  type="text"
                  name="breed"
                  className="form-control"
                  placeholder="e.g. Domestic Shorthair, Persian, German Shepherd"
                  value={formData.breed}
                  onChange={handleChange}
                />
              </div>

              {/* Gender */}
              <div className="col-md-6">
                <label htmlFor="petform-gender" className="form-label fw-semibold">Gender</label>
                <select
                  id="petform-gender"
                  name="gender"
                  className="form-select"
                  value={formData.gender}
                  onChange={handleChange}
                >
                  <option value="Male">Male ♂</option>
                  <option value="Female">Female ♀</option>
                  <option value="Unknown">Unknown / Not Sure</option>
                </select>
              </div>

              {/* Date of Birth */}
              <div className="col-md-6">
                <label htmlFor="petform-date-of-birth" className="form-label fw-semibold">
                  Date of Birth <span className="text-muted small">(or Approximate)</span>
                </label>
                <input
                  id="petform-date-of-birth"
                  max={todayISO()}
                  type="date"
                  name="date_of_birth"
                  className="form-control"
                  value={formData.date_of_birth}
                  onChange={handleChange}
                />
              </div>

              {/* Photograph Upload Section */}
              <div className="col-12">
                <span className="form-label fw-semibold d-block">Pet Photograph</span>
                <div className="btn-group w-100 mb-2">
                  <button
                    type="button"
                    className={`btn btn-sm ${uploadMode === 'file' ? 'btn-primary' : 'btn-outline-secondary'}`}
                    onClick={() => setUploadMode('file')}
                  >
                    📁 Upload from Computer (Multer)
                  </button>
                  <button
                    type="button"
                    className={`btn btn-sm ${uploadMode === 'url' ? 'btn-primary' : 'btn-outline-secondary'}`}
                    onClick={() => setUploadMode('url')}
                  >
                    🔗 Image URL
                  </button>
                </div>

                {uploadMode === 'file' ? (
                  <div className="input-group mb-2">
                    <input
                      type="file"
                      ref={fileInputRef}
                      className="form-control"
                      accept="image/*"
                      aria-label="Pet photograph file"
                      onChange={handleFileChange}
                    />
                    {previewUrl && (
                      <button
                        type="button"
                        className="btn btn-outline-danger"
                        onClick={handleClearPhoto}
                      >
                        Remove
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="input-group mb-2">
                    <input
                      type="text"
                      inputMode="url"
                      name="image_url"
                      className="form-control"
                      placeholder="https://example.com/pet-photo.jpg"
                      value={formData.image_url}
                      onChange={(e) => {
                        handleChange(e);
                        setPreviewUrl(e.target.value);
                      }}
                    />
                    {previewUrl && (
                      <button
                        type="button"
                        className="btn btn-outline-danger"
                        onClick={handleClearPhoto}
                      >
                        Clear
                      </button>
                    )}
                  </div>
                )}

                {/* Photo Preview */}
                {previewUrl && (
                  <div className="mt-2 text-center p-2 bg-light rounded border">
                    <img
                      src={previewUrl}
                      alt="Preview"
                      style={{ maxHeight: '180px', objectFit: 'contain' }}
                      className="rounded"
                    />
                  </div>
                )}
              </div>

              {/* Additional Information */}
              <div className="col-12">
                <label htmlFor="petform-additional-information" className="form-label fw-semibold">
                  Additional Information / Care Notes
                </label>
                <textarea
                  id="petform-additional-information"
                  name="additional_information"
                  rows="3"
                  className="form-control"
                  placeholder="e.g. Diet requirements, microchip number, temperament, allergies, favorite toys..."
                  value={formData.additional_information}
                  onChange={handleChange}
                ></textarea>
              </div>

              {/* Submit Buttons */}
              <div className="col-12 mt-4 d-flex justify-content-end gap-2 border-top pt-3">
                <Link
                  to={isEditMode ? `/pets/${id}` : '/pets'}
                  className="btn btn-outline-secondary"
                  disabled={submitting}
                >
                  Cancel
                </Link>
                <button
                  type="submit"
                  className="btn btn-warning fw-bold px-4"
                  disabled={submitting}
                >
                  {submitting ? (statusText || 'Saving...') : isEditMode ? 'Update Profile' : 'Save Pet Profile'}
                </button>
              </div>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
