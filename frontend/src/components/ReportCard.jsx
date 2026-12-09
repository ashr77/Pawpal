import { useState } from 'react';
import { Link } from 'react-router-dom';
import UrgencyBadge from './UrgencyBadge';
import StatusBadge from './StatusBadge';
import VerifiedBadge from './VerifiedBadge';
import Icon, { PawGlyph } from './ui/Icon';

function formatDate(value) {
  if (!value) return '';
  return new Date(value).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

/** Rescue report summary card (image, urgency, location, coordination stats). */
export default function ReportCard({ report }) {
  const [imageFailed, setImageFailed] = useState(false);
  const showImage = report.image_url && !imageFailed;
  const offers = Number(report.offers_count || 0);
  const updates = Number(report.updates_count || 0);

  return (
    <article className="pp-report-card">
      <div className="pp-report-card__media">
        {showImage ? (
          <img src={report.image_url} alt={`${report.animal_type} reported at ${report.location}`} loading="lazy" onError={() => setImageFailed(true)} />
        ) : (
          <div className="pp-report-card__placeholder" aria-hidden="true">
            <PawGlyph size={34} />
            <span>{report.animal_type}</span>
          </div>
        )}
        <div className="pp-report-card__badges">
          <UrgencyBadge urgency={report.urgency} />
        </div>
      </div>

      <div className="pp-report-card__body">
        <div className="pp-report-card__kicker">
          <span>{report.animal_type}</span>
          <span className="pp-dot" aria-hidden="true" />
          <span>{report.report_type}</span>
        </div>

        <h3 className="pp-report-card__title">
          <Link to={`/reports/${report.id}`} className="stretched-link">
            {report.location}
          </Link>
        </h3>

        <p className="pp-report-card__desc text-truncate-2">{report.description}</p>

        <div className="pp-report-card__stats">
          <span>
            <Icon name="handHeart" size={16} />
            <strong>{offers}</strong> {offers === 1 ? 'offer' : 'offers'}
          </span>
          <span>
            <Icon name="activity" size={16} />
            <strong>{updates}</strong> {updates === 1 ? 'update' : 'updates'}
          </span>
        </div>

        <div className="pp-report-card__footer">
          <span className="d-inline-flex gap-1 flex-wrap">
            <StatusBadge status={report.status} />
            {report.verification_status && <VerifiedBadge status={report.verification_status} />}
          </span>
          <span className="pp-report-card__meta">
            {report.reporter_name ? `${report.reporter_name} · ` : ''}
            {formatDate(report.created_at)}
          </span>
        </div>
      </div>
    </article>
  );
}
