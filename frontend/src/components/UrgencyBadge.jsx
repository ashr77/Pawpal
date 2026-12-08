const TONES = {
  Critical: 'critical',
  Urgent: 'urgent',
  Normal: 'calm',
};

export default function UrgencyBadge({ urgency }) {
  const label = urgency || 'Normal';
  const tone = TONES[label] || 'neutral';

  return (
    <span className={`pp-badge pp-badge--${tone} pp-badge--solid-dot`}>
      {label}
    </span>
  );
}
