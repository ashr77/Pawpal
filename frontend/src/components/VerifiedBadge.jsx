/**
 * Administrative verification indicator (project outline, feature 2.7).
 * "Verified" means an administrator reviewed the report. It does not guarantee
 * every claim or a rescue outcome. The unverified state uses the default muted badge tone.
 */
export default function VerifiedBadge({ status }) {
  const verified = status === 'Verified';
  const title = verified
    ? 'Reviewed by a PawPal administrator. This does not guarantee every detail.'
    : 'Not yet reviewed by a PawPal administrator.';
  return (
    <span className={`pp-badge ${verified ? 'pp-badge--success' : ''}`} title={title}>
      {verified ? 'Verified' : 'Unverified'}
    </span>
  );
}
