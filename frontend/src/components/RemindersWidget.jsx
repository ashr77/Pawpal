import { Link } from 'react-router-dom';

export default function RemindersWidget({ reminders = [], summary = {}, loading = false }) {
  if (loading) {
    return (
      <div className="card shadow-sm border-0 mb-4 p-4 text-center">
        <div className="spinner-border spinner-border-sm text-warning" role="status"></div>
        <span className="ms-2 text-muted small">Loading health reminders...</span>
      </div>
    );
  }

  const { overdueCount = 0, dueTodayCount = 0, upcomingCount = 0, totalActive = 0 } = summary;

  if (totalActive === 0) {
    return (
      <div className="card shadow-sm border-0 mb-4 border-start border-4 border-success bg-light">
        <div className="card-body d-flex align-items-center justify-content-between p-3">
          <div className="d-flex align-items-center gap-2">
            <span style={{ fontSize: '1.5rem' }}>✨</span>
            <div>
              <h6 className="fw-bold mb-0 text-success">All Pet Health Schedules Are Up to Date!</h6>
              <span className="text-muted small">No vaccines, dewormers, or medications currently due.</span>
            </div>
          </div>
          <Link to="/pets/new" className="btn btn-outline-success btn-sm fw-semibold">
            + Add Pet
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="card shadow-sm border-0 mb-4">
      <div className="card-header bg-white py-3 border-bottom d-flex justify-content-between align-items-center flex-wrap gap-2">
        <div className="d-flex align-items-center gap-2">
          <span style={{ fontSize: '1.4rem' }}>⏰</span>
          <h5 className="fw-bold mb-0">Automated Health Reminders</h5>
        </div>
        <div className="d-flex gap-2">
          {overdueCount > 0 && (
            <span className="badge bg-danger">
              🔴 {overdueCount} Overdue
            </span>
          )}
          {dueTodayCount > 0 && (
            <span className="badge bg-success">
              🟢 {dueTodayCount} Due Today
            </span>
          )}
          {upcomingCount > 0 && (
            <span className="badge bg-warning text-dark">
              🟡 {upcomingCount} Upcoming (7d)
            </span>
          )}
        </div>
      </div>

      <div className="card-body p-0">
        <div className="list-group list-group-flush">
          {reminders.map((rem) => {
            let badgeBg = 'bg-secondary';
            let statusText = rem.reminder_status;
            let borderClass = '';

            if (rem.reminder_status === 'Overdue') {
              badgeBg = 'bg-danger text-white';
              statusText = `🔴 Overdue by ${Math.abs(rem.days_until_due)} day${Math.abs(rem.days_until_due) === 1 ? '' : 's'}`;
              borderClass = 'border-start border-4 border-danger';
            } else if (rem.reminder_status === 'Due Today') {
              badgeBg = 'bg-success text-white';
              statusText = '🟢 Due Today!';
              borderClass = 'border-start border-4 border-success';
            } else if (rem.reminder_status === 'Upcoming') {
              badgeBg = 'bg-warning text-dark';
              statusText = `🟡 Due in ${rem.days_until_due} day${rem.days_until_due === 1 ? '' : 's'}`;
              borderClass = 'border-start border-4 border-warning';
            }

            return (
              <div
                key={rem.id}
                className={`list-group-item list-group-item-action d-flex justify-content-between align-items-center p-3 ${borderClass}`}
              >
                <div className="d-flex align-items-center gap-3">
                  <div
                    style={{
                      width: '44px',
                      height: '44px',
                      borderRadius: '50%',
                      backgroundColor: 'var(--pp-blush-100)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: '1.25rem',
                      overflow: 'hidden',
                    }}
                  >
                    {rem.pet_image_url ? (
                      <img
                        src={rem.pet_image_url}
                        alt={rem.pet_name}
                        style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                      />
                    ) : (
                      <span>{rem.animal_type?.toLowerCase() === 'cat' ? '🐱' : '🐶'}</span>
                    )}
                  </div>
                  <div>
                    <div className="d-flex align-items-center gap-2">
                      <span className="fw-bold">{rem.pet_name}</span>
                      <span className="badge bg-light text-muted border">
                        {rem.record_category}
                      </span>
                    </div>
                    <div className="fw-semibold text-dark">{rem.item_name}</div>
                    <div className="text-muted small">
                      Scheduled date: <strong>{rem.next_due_date}</strong>
                      {rem.notes && <span className="ms-2 fst-italic">({rem.notes})</span>}
                    </div>
                  </div>
                </div>

                <div className="d-flex align-items-center gap-2">
                  <span className={`badge ${badgeBg} py-2 px-3 fw-semibold`}>
                    {statusText}
                  </span>
                  <Link
                    to={`/pets/${rem.pet_id}`}
                    className="btn btn-sm btn-outline-primary ms-1"
                    title="View Pet & Update Record"
                  >
                    Update &rarr;
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
