import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../services/api';

export default function ProfilePage() {
  const { user, updateProfile } = useAuth();

  // Profile details state
  const [formData, setFormData] = useState({
    name: user?.name || '',
    phone: user?.phone || '',
    area: user?.area || '',
  });
  const [profileMsg, setProfileMsg] = useState('');
  const [profileErr, setProfileErr] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  // Change password state
  const [pwdData, setPwdData] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [pwdMsg, setPwdMsg] = useState('');
  const [pwdErr, setPwdErr] = useState('');
  const [savingPwd, setSavingPwd] = useState(false);

  const handleProfileSubmit = async (e) => {
    e.preventDefault();
    setProfileMsg('');
    setProfileErr('');
    setSavingProfile(true);

    try {
      await updateProfile(formData);
      setProfileMsg('Profile updated successfully!');
    } catch (err) {
      setProfileErr(err.message || 'Failed to update profile.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handlePasswordSubmit = async (e) => {
    e.preventDefault();
    setPwdMsg('');
    setPwdErr('');

    if (pwdData.newPassword.length < 6) {
      setPwdErr('New password must be at least 6 characters long.');
      return;
    }

    if (pwdData.newPassword !== pwdData.confirmPassword) {
      setPwdErr('New password and confirmation do not match.');
      return;
    }

    setSavingPwd(true);
    try {
      await apiRequest('/api/users/me/password', {
        method: 'PATCH',
        body: JSON.stringify({
          currentPassword: pwdData.currentPassword,
          newPassword: pwdData.newPassword,
        }),
      });
      setPwdMsg('Password updated successfully!');
      setPwdData({ currentPassword: '', newPassword: '', confirmPassword: '' });
    } catch (err) {
      setPwdErr(err.message || 'Failed to update password.');
    } finally {
      setSavingPwd(false);
    }
  };

  return (
    <div className="my-4">
      {/* Quick Navigation Cards */}
      <div className="row g-3 mb-4">
        <div className="col-md-4">
          <div className="card shadow-sm border-0 p-3 bg-light text-center h-100">
            <h5 className="fw-bold mb-1">🐾 My Pets</h5>
            <p className="text-muted small mb-3">Manage companion records & health alerts</p>
            <Link to="/pets" className="btn btn-warning btn-sm fw-semibold mt-auto">
              Open Pet Dashboard &rarr;
            </Link>
          </div>
        </div>
        <div className="col-md-4">
          <div className="card shadow-sm border-0 p-3 bg-light text-center h-100">
            <h5 className="fw-bold mb-1">🚨 My Reports</h5>
            <p className="text-muted small mb-3">Track submitted rescue cases and offers</p>
            <Link to="/my-reports" className="btn btn-primary btn-sm fw-semibold mt-auto">
              View My Reports &rarr;
            </Link>
          </div>
        </div>
        <div className="col-md-4">
          <div className="card shadow-sm border-0 p-3 bg-light text-center h-100">
            <h5 className="fw-bold mb-1">🤝 My Volunteering</h5>
            <p className="text-muted small mb-3">Review assistance offers and assignments</p>
            <Link to="/my-volunteering" className="btn btn-info btn-sm text-dark fw-semibold mt-auto">
              View Activity &rarr;
            </Link>
          </div>
        </div>
      </div>

      <div className="row justify-content-center g-4">
      {/* Profile Information Card */}
      <div className="col-lg-6">
        <div className="card shadow-sm border-0 p-4 h-100">
          <div className="d-flex justify-content-between align-items-center mb-3 border-bottom pb-3">
            <h3 className="fw-bold mb-0">👤 Profile Details</h3>
            <span className={`badge ${user?.role === 'ADMIN' ? 'bg-danger' : 'bg-primary'}`}>
              {user?.role}
            </span>
          </div>

          {profileMsg && <div className="alert alert-success py-2">{profileMsg}</div>}
          {profileErr && <div className="alert alert-danger py-2">{profileErr}</div>}

          <form onSubmit={handleProfileSubmit}>
            <div className="mb-3">
              <label htmlFor="profile-email-address-fixed" className="form-label fw-semibold">Email Address (Fixed)</label>
              <input
                  id="profile-email-address-fixed"
                type="text"
                disabled
                className="form-control bg-light"
                value={user?.email || ''}
              />
            </div>

            <div className="mb-3">
              <label htmlFor="profile-full-name" className="form-label fw-semibold">Full Name *</label>
              <input
                  id="profile-full-name"
                type="text"
                required
                className="form-control"
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              />
            </div>

            <div className="mb-3">
              <label htmlFor="profile-contact-phone" className="form-label fw-semibold">Contact Phone</label>
              <input
                  id="profile-contact-phone"
                type="text"
                className="form-control"
                placeholder="e.g. 017xxxxxxxx"
                value={formData.phone}
                onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
              />
            </div>

            <div className="mb-4">
              <label htmlFor="profile-general-area-district" className="form-label fw-semibold">General Area / District</label>
              <input
                  id="profile-general-area-district"
                type="text"
                className="form-control"
                placeholder="e.g. Mirpur, Dhaka"
                value={formData.area}
                onChange={(e) => setFormData({ ...formData, area: e.target.value })}
              />
            </div>

            <button
              type="submit"
              disabled={savingProfile}
              className="btn btn-warning fw-bold px-4 py-2"
            >
              {savingProfile ? 'Saving...' : 'Save Profile Changes'}
            </button>
          </form>
        </div>
      </div>

      {/* Security & Password Card */}
      <div className="col-lg-6">
        <div className="card shadow-sm border-0 p-4 h-100">
          <div className="border-bottom pb-3 mb-3">
            <h3 className="fw-bold mb-0">🔒 Account Security</h3>
            <p className="text-muted small mb-0">Change your password to keep your account safe</p>
          </div>

          {pwdMsg && <div className="alert alert-success py-2">{pwdMsg}</div>}
          {pwdErr && <div className="alert alert-danger py-2">{pwdErr}</div>}

          <form onSubmit={handlePasswordSubmit}>
            <div className="mb-3">
              <label htmlFor="profile-current-password" className="form-label fw-semibold">Current Password *</label>
              <input
                  id="profile-current-password"
                type="password"
                required
                className="form-control"
                placeholder="Enter current password"
                value={pwdData.currentPassword}
                onChange={(e) => setPwdData({ ...pwdData, currentPassword: e.target.value })}
              />
            </div>

            <div className="mb-3">
              <label htmlFor="profile-new-password" className="form-label fw-semibold">New Password *</label>
              <input
                  id="profile-new-password"
                type="password"
                required
                className="form-control"
                placeholder="At least 6 characters"
                value={pwdData.newPassword}
                onChange={(e) => setPwdData({ ...pwdData, newPassword: e.target.value })}
              />
            </div>

            <div className="mb-4">
              <label htmlFor="profile-confirm-new-password" className="form-label fw-semibold">Confirm New Password *</label>
              <input
                  id="profile-confirm-new-password"
                type="password"
                required
                className="form-control"
                placeholder="Re-enter new password"
                value={pwdData.confirmPassword}
                onChange={(e) => setPwdData({ ...pwdData, confirmPassword: e.target.value })}
              />
            </div>

            <button
              type="submit"
              disabled={savingPwd}
              className="btn btn-outline-dark fw-bold px-4 py-2"
            >
              {savingPwd ? 'Updating Password...' : 'Update Password'}
            </button>
          </form>
        </div>
      </div>
      </div>
    </div>
  );
}
