import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiRequest } from '../../services/api';

const EMPTY = {
  name: '',
  address: '',
  area: '',
  phone: '',
  services: '',
  opening_hours: '',
  approximate_cost: '',
  emergency_available: false,
};

/** FR-19: administrator clinic management (list, add, edit, delete). */
export default function AdminClinicsPanel() {
  const [clinics, setClinics] = useState([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState(null); // null = closed; { id?, ...fields } = open
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [flash, setFlash] = useState(null);
  const [filter, setFilter] = useState('');

  const load = useCallback(async () => {
    try {
      setLoading(true);
      const d = await apiRequest('/api/clinics');
      setClinics(d.clinics);
    } catch (err) {
      setFlash({ type: 'danger', text: err.message });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const openNew = () => {
    setFormError('');
    setForm({ ...EMPTY });
  };
  const openEdit = (c) => {
    setFormError('');
    setForm({
      id: c.id,
      name: c.name,
      address: c.address,
      area: c.area,
      phone: c.phone,
      services: c.services,
      opening_hours: c.opening_hours || '',
      approximate_cost: c.approximate_cost || '',
      emergency_available: Boolean(c.emergency_available),
    });
  };

  const change = (e) => {
    const { name, value, type, checked } = e.target;
    setForm((f) => ({ ...f, [name]: type === 'checkbox' ? checked : value }));
  };

  const save = async (e) => {
    e.preventDefault();
    setFormError('');
    setSaving(true);
    const { id, ...fields } = form;
    try {
      const res = await apiRequest(id ? `/api/admin/clinics/${id}` : '/api/admin/clinics', {
        method: id ? 'PATCH' : 'POST',
        body: JSON.stringify(fields),
      });
      setFlash({ type: 'success', text: res.message });
      setForm(null);
      await load();
    } catch (err) {
      setFormError(err.message || 'Could not save the clinic.');
    } finally {
      setSaving(false);
    }
  };

  const remove = async (c) => {
    if (!window.confirm(`Delete "${c.name}" from the directory? This cannot be undone.`)) return;
    try {
      const res = await apiRequest(`/api/admin/clinics/${c.id}`, { method: 'DELETE' });
      setFlash({ type: 'success', text: res.message });
      await load();
    } catch (err) {
      setFlash({ type: 'danger', text: err.message });
    }
  };

  const shown = clinics.filter((c) => `${c.name} ${c.area}`.toLowerCase().includes(filter.trim().toLowerCase()));

  return (
    <>
      {flash && (
        <div className={`alert alert-${flash.type} alert-dismissible`} role="status">
          {flash.text}
          <button type="button" className="btn-close" aria-label="Close" onClick={() => setFlash(null)}></button>
        </div>
      )}

      {form ? (
        <form className="card shadow-sm border-0 p-4 mb-4" onSubmit={save} aria-labelledby="clinic-form-title">
          <h2 id="clinic-form-title" className="h5 fw-bold mb-3">{form.id ? 'Edit clinic' : 'Add a clinic'}</h2>
          {formError && <div className="alert alert-danger py-2" role="alert">{formError}</div>}
          <div className="row g-3">
            <div className="col-md-6">
              <label htmlFor="clinic-name" className="form-label fw-semibold">Clinic name *</label>
              <input id="clinic-name" name="name" className="form-control" required maxLength={255} value={form.name} onChange={change} />
            </div>
            <div className="col-md-6">
              <label htmlFor="clinic-phone" className="form-label fw-semibold">Contact phone *</label>
              <input id="clinic-phone" name="phone" type="tel" className="form-control" required maxLength={50} value={form.phone} onChange={change} />
            </div>
            <div className="col-md-8">
              <label htmlFor="clinic-address" className="form-label fw-semibold">Address *</label>
              <input id="clinic-address" name="address" className="form-control" required maxLength={500} value={form.address} onChange={change} />
            </div>
            <div className="col-md-4">
              <label htmlFor="clinic-area" className="form-label fw-semibold">Area *</label>
              <input id="clinic-area" name="area" className="form-control" required maxLength={100} placeholder="e.g. Dhanmondi" value={form.area} onChange={change} />
            </div>
            <div className="col-12">
              <label htmlFor="clinic-services" className="form-label fw-semibold">Available services * <span className="text-muted small fw-normal">(comma-separated)</span></label>
              <textarea id="clinic-services" name="services" rows="2" className="form-control" required maxLength={2000} value={form.services} onChange={change}></textarea>
            </div>
            <div className="col-md-6">
              <label htmlFor="clinic-hours" className="form-label fw-semibold">Opening hours <span className="text-muted small fw-normal">(optional)</span></label>
              <input id="clinic-hours" name="opening_hours" className="form-control" maxLength={255} placeholder="e.g. 10:00 AM - 9:00 PM" value={form.opening_hours} onChange={change} />
            </div>
            <div className="col-md-6">
              <label htmlFor="clinic-cost" className="form-label fw-semibold">Approximate cost <span className="text-muted small fw-normal">(optional)</span></label>
              <input id="clinic-cost" name="approximate_cost" className="form-control" maxLength={100} placeholder="e.g. ৳500 - ৳1000" value={form.approximate_cost} onChange={change} />
            </div>
            <div className="col-12">
              <div className="form-check">
                <input id="clinic-emergency" name="emergency_available" type="checkbox" className="form-check-input" checked={form.emergency_available} onChange={change} />
                <label htmlFor="clinic-emergency" className="form-check-label">Emergency service available</label>
              </div>
            </div>
          </div>
          <div className="d-flex justify-content-end gap-2 mt-3">
            <button type="button" className="btn btn-outline-secondary" disabled={saving} onClick={() => setForm(null)}>Cancel</button>
            <button type="submit" className="btn btn-primary fw-semibold" disabled={saving}>
              {saving ? 'Saving...' : form.id ? 'Save changes' : 'Add clinic'}
            </button>
          </div>
        </form>
      ) : (
        <div className="d-flex justify-content-between align-items-end flex-wrap gap-2 mb-3">
          <div>
            <label htmlFor="admin-clinic-filter" className="form-label small fw-semibold text-muted mb-1">Filter</label>
            <input id="admin-clinic-filter" type="search" className="form-control" placeholder="Name or area" value={filter} onChange={(e) => setFilter(e.target.value)} />
          </div>
          <button type="button" className="btn btn-primary fw-semibold" onClick={openNew}>+ Add clinic</button>
        </div>
      )}

      {loading ? (
        <div className="text-center py-4">
          <div className="spinner-border text-primary" role="status">
            <span className="visually-hidden">Loading clinics...</span>
          </div>
        </div>
      ) : shown.length === 0 ? (
        <div className="text-center text-muted py-4 bg-white rounded shadow-sm" role="status">No clinics found.</div>
      ) : (
        <div className="table-responsive bg-white rounded shadow-sm">
          <table className="table align-middle mb-0">
            <thead>
              <tr>
                <th scope="col">Clinic</th>
                <th scope="col">Area</th>
                <th scope="col">Phone</th>
                <th scope="col">Hours</th>
                <th scope="col">Emergency</th>
                <th scope="col" className="text-end">Actions</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((c) => (
                <tr key={c.id}>
                  <td><Link to={`/clinics/${c.id}`}>{c.name}</Link></td>
                  <td>{c.area}</td>
                  <td className="text-nowrap">{c.phone}</td>
                  <td>{c.opening_hours || <span className="text-muted fst-italic">Not available</span>}</td>
                  <td>{c.emergency_available ? 'Yes' : 'No'}</td>
                  <td className="text-end text-nowrap">
                    <button type="button" className="btn btn-sm btn-outline-primary me-1" onClick={() => openEdit(c)}>
                      Edit<span className="visually-hidden"> {c.name}</span>
                    </button>
                    <button type="button" className="btn btn-sm btn-outline-danger" onClick={() => remove(c)}>
                      Delete<span className="visually-hidden"> {c.name}</span>
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
