import { useState, useEffect } from 'react';
import { todayISO, toISODate } from '../utils/dates';

export default function HealthRecordModal({
  show,
  onClose,
  onSubmit,
  initialData = null,
  petName = 'Pet',
}) {
  const [formData, setFormData] = useState({
    record_category: 'Vaccination',
    item_name: '',
    administered_date: todayISO(),
    next_due_date: '',
    notes: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (initialData) {
      setFormData({
        record_category: initialData.record_category || 'Vaccination',
        item_name: initialData.item_name || '',
        administered_date: toISODate(initialData.administered_date),
        next_due_date: toISODate(initialData.next_due_date),
        notes: initialData.notes || '',
      });
    } else {
      setFormData({
        record_category: 'Vaccination',
        item_name: '',
        administered_date: todayISO(),
        next_due_date: '',
        notes: '',
      });
    }
    setError('');
  }, [initialData, show]);

  if (!show) return null;

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.item_name.trim()) {
      setError('Item/Vaccine/Medication name is required.');
      return;
    }
    if (!formData.administered_date) {
      setError('Date administered is required.');
      return;
    }

    setSubmitting(true);
    setError('');
    try {
      await onSubmit(formData);
      onClose();
    } catch (err) {
      setError(err.message || 'Failed to save health record.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="modal fade show d-block"
      style={{ backgroundColor: 'rgba(43,23,25,0.5)', zIndex: 1050 }}
      tabIndex="-1"
      role="dialog"
      aria-modal="true"
      aria-label="Health record form"
    >
      <div className="modal-dialog modal-dialog-centered">
        <div className="modal-content shadow-lg border-0">
          <div className="modal-header bg-dark text-white">
            <h5 className="modal-title fw-bold">
              {initialData ? '✏️ Edit Health Record' : `💉 Log Health Record for ${petName}`}
            </h5>
            <button
              type="button"
              className="btn-close btn-close-white"
              onClick={onClose}
              disabled={submitting}
            ></button>
          </div>

          <form onSubmit={handleSubmit}>
            <div className="modal-body p-4">
              {error && <div className="alert alert-danger py-2">{error}</div>}

              {/* Record Category */}
              <div className="mb-3">
                <label htmlFor="healthrecord-record-category" className="form-label fw-semibold">
                  Record Category <span className="text-danger">*</span>
                </label>
                <select
                  id="healthrecord-record-category"
                  name="record_category"
                  className="form-select"
                  value={formData.record_category}
                  onChange={handleChange}
                  required
                >
                  <option value="Vaccination">💉 Vaccination (Rabies, DHPP, Tricat, etc.)</option>
                  <option value="Medication">💊 Medication (Antibiotics, Supplements, Eye Drops)</option>
                  <option value="Deworming">🪱 Deworming (Pyrantel, Drontal, NexGard)</option>
                </select>
              </div>

              {/* Item Name */}
              <div className="mb-3">
                <label htmlFor="healthrecord-item-name" className="form-label fw-semibold">
                  Item / Treatment Name <span className="text-danger">*</span>
                </label>
                <input
                  id="healthrecord-item-name"
                  type="text"
                  name="item_name"
                  className="form-control"
                  placeholder="e.g. Annual Rabies Booster, Drontal Plus"
                  value={formData.item_name}
                  onChange={handleChange}
                  required
                />
              </div>

              <div className="row">
                {/* Administered Date */}
                <div className="col-md-6 mb-3">
                  <label htmlFor="hr-administered" className="form-label fw-semibold">
                    Administered Date <span className="text-danger">*</span>
                  </label>
                  <input
                    id="hr-administered"
                    type="date"
                    name="administered_date"
                    className="form-control"
                    value={formData.administered_date}
                    onChange={handleChange}
                    required
                  />
                </div>

                {/* Next Due Date */}
                <div className="col-md-6 mb-3">
                  <label htmlFor="hr-next-due" className="form-label fw-semibold">
                    Next Due Date <span className="text-muted small">(for Reminders)</span>
                  </label>
                  <input
                    id="hr-next-due"
                    type="date"
                    name="next_due_date"
                    min={formData.administered_date || undefined}
                    className="form-control"
                    value={formData.next_due_date}
                    onChange={handleChange}
                  />
                  <div className="form-text small">
                    Triggers automated dashboard reminders when due.
                  </div>
                </div>
              </div>

              {/* Notes */}
              <div className="mb-3">
                <label htmlFor="healthrecord-notes" className="form-label fw-semibold">Notes / Veterinarian Details</label>
                <textarea
                  id="healthrecord-notes"
                  name="notes"
                  rows="3"
                  className="form-control"
                  placeholder="e.g. Given at Central Vet Hospital by Dr. Hasan. Next dose after 1 year."
                  value={formData.notes}
                  onChange={handleChange}
                ></textarea>
              </div>
            </div>

            <div className="modal-footer bg-light">
              <button
                type="button"
                className="btn btn-outline-secondary"
                onClick={onClose}
                disabled={submitting}
              >
                Cancel
              </button>
              <button type="submit" className="btn btn-warning fw-semibold px-4" disabled={submitting}>
                {submitting ? 'Saving...' : initialData ? 'Update Record' : 'Save Record'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
