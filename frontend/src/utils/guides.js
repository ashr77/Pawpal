/** Small presentation helpers for Knowledge Hub guides (no network, no content changes). */

/** Icon name (components/ui/Icon) per category; unknown categories get a book icon. */
const CATEGORY_ICONS = {
  'Harmful Foods': 'alert',
  'Hygiene & Grooming': 'sparkle',
  Nutrition: 'heart',
  'Vaccination & Prevention': 'shield',
  'Warning Signs': 'siren',
  'General Pet Care': 'paw',
  'Rescue & Safety': 'handHeart',
};
export const categoryIcon = (name) => CATEGORY_ICONS[name] || 'book';

const KNOWN_PUBLISHERS = { 'aspca.org': 'ASPCA', 'rspca.org.uk': 'RSPCA', 'avma.org': 'AVMA', 'vet.cornell.edu': 'Cornell University' };

/**
 * Publishing organisation, derived only from the stored reference: the last "(...)" in the
 * reference title (e.g. "Cat Grooming Tips (ASPCA)"), else a known domain, else the bare domain.
 */
export function sourceOrganisation(article) {
  const m = /\(([^()]+)\)\s*$/.exec(article?.reference_title || '');
  if (m) return m[1].trim();
  try {
    const host = new URL(article.reference_url).hostname.replace(/^www\./, '');
    const known = Object.keys(KNOWN_PUBLISHERS).find((d) => host === d || host.endsWith(`.${d}`));
    return known ? KNOWN_PUBLISHERS[known] : host;
  } catch {
    return '';
  }
}

/** Domain shown next to the external link, e.g. "aspca.org". */
export function referenceDomain(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}

/** First paragraph as plain text, used for card excerpts (truncated visually with CSS). */
export function excerpt(content) {
  const first = String(content || '').replace(/\r\n/g, '\n').split(/\n\s*\n/).map((p) => p.trim()).find(Boolean) || '';
  return first.replace(/^#{1,3}\s+/, '').replace(/\*\*/g, '');
}

/** Estimated reading time in minutes (about 200 words per minute, minimum 1). */
export function readingMinutes(content) {
  const words = String(content || '').trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / 200));
}

/**
 * Up to `limit` genuinely related published guides: same animal AND topic first, then same animal,
 * then same topic. Guides that share neither are never used as filler, so the result may be shorter
 * (or empty, in which case the section is hidden). The current article is excluded; no duplicates.
 */
export function relatedGuides(current, all, limit = 3) {
  const seen = new Set([current.id]);
  return all
    .filter((a) => !seen.has(a.id) && seen.add(a.id))
    .map((a) => ({
      a,
      s: (a.animal_type === current.animal_type ? 2 : 0) + (a.category_id === current.category_id ? 1 : 0),
    }))
    .filter((x) => x.s > 0)
    .sort((x, y) => y.s - x.s || x.a.title.localeCompare(y.a.title))
    .slice(0, limit)
    .map((x) => x.a);
}
