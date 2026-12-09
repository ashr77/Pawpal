const TONES = {
  Critical: 'critical',
  Urgent: 'urgent',
  Normal: 'calm',
};

const SOURCE_NOTE = 'Urgency selected by the reporter. It is not a professional or veterinary assessment.';

/**
 * Urgency badge. FR-08: urgency is always identified as reporter-selected:
 * a tooltip / screen-reader label everywhere, plus visible text when `showSource` is set.
 */
export default function UrgencyBadge({ urgency, showSource = false }) {
  const label = urgency || 'Normal';
  const tone = TONES[label] || 'neutral';

  return (
    <span className="d-inline-flex align-items-center gap-1 flex-wrap">
      <span className={`pp-badge pp-badge--${tone} pp-badge--solid-dot`} title={SOURCE_NOTE}>
        {label}
        <span className="visually-hidden"> urgency, selected by the reporter</span>
      </span>
      {showSource && (
        <span className="small text-muted fst-italic" title={SOURCE_NOTE}>
          reporter-selected
        </span>
      )}
    </span>
  );
}
