const TONES = {
  Active: 'calm',
  'In Progress': 'urgent',
  Resolved: 'success',
};

export default function StatusBadge({ status }) {
  const label = status || 'Active';
  const tone = TONES[label] || 'neutral';

  return <span className={`pp-badge pp-badge--${tone}`}>{label}</span>;
}
