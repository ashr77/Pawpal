import { Fragment } from 'react';
import Icon from './ui/Icon';

/**
 * Safe article renderer: a small, Markdown-like plain-text format rendered with React elements
 * only (never HTML), so admin-written content cannot inject markup or scripts. The words of an
 * article are never changed; only their presentation.
 *
 * Supported (existing plain-text guides and future ones):
 *   blank line                    → new block
 *   "## Heading" / "### Sub"      → section heading / subheading ("# Heading" = "## Heading")
 *   "Label: text…" (≤ 6 words)    → paragraph with a bold introductory label
 *   "- item" / "* item"           → bulleted list (an optional first line is kept as its intro)
 *   "1. item"                     → numbered list
 *   "**important**"               → bold emphasis
 *   3+ consecutive paragraphs of the form "<subject> can … / <subject> have been linked …"
 *                                 → a scannable fact list with the subject in bold (e.g. harmful foods)
 *   blocks led by "What to do", "Warning sign(s)", "Emergency" or "Important" → highlighted note
 */

const CALLOUT = /^(what to do|warning signs?|emergency|important)\b/i;
const LEAD_IN = /^([^:.!?\n]{2,48}):\s+(\S[\s\S]*)$/;
const FACT = /^(.{3,90}?)\s+(can|have been linked|has been linked)\s/;

/** Decorative line icon for a highlighted note, chosen from its label. */
function noteIcon(label) {
  if (/^warning/i.test(label)) return 'alert';
  if (/^emergency/i.test(label)) return 'siren';
  if (/^important/i.test(label)) return 'alert';
  return 'heart';
}

function Note({ label, children }) {
  return (
    <aside className="pp-prose__note">
      <span className="pp-prose__note-icon"><Icon name={noteIcon(label)} size={22} /></span>
      <div className="pp-prose__note-body">{children}</div>
    </aside>
  );
}

function inline(text) {
  return String(text)
    .split(/(\*\*[^*]+\*\*)/g)
    .map((part, i) =>
      part.startsWith('**') && part.endsWith('**') && part.length > 4 ? <strong key={i}>{part.slice(2, -2)}</strong> : <Fragment key={i}>{part}</Fragment>
    );
}

function listOf(lines) {
  if (lines.length && lines.every((l) => /^[-*]\s+/.test(l))) return { ordered: false, items: lines.map((l) => l.replace(/^[-*]\s+/, '')) };
  if (lines.length && lines.every((l) => /^\d+[.)]\s+/.test(l))) return { ordered: true, items: lines.map((l) => l.replace(/^\d+[.)]\s+/, '')) };
  return null;
}

function List({ list }) {
  const Tag = list.ordered ? 'ol' : 'ul';
  return (
    <Tag className="pp-prose__list">
      {list.items.map((item, j) => (
        <li key={j}>{inline(item)}</li>
      ))}
    </Tag>
  );
}

/** Classifies a block so consecutive "fact" paragraphs can be grouped. */
function classify(block) {
  const lines = block.split('\n').map((l) => l.trim()).filter(Boolean);
  const single = lines.length === 1 ? lines[0] : null;
  const fact = single && !LEAD_IN.test(single) ? FACT.exec(single) : null;
  return { block, lines, fact };
}

function renderBlock({ lines }, key, isFirst) {
  const first = lines[0];

  const h = /^(#{1,3})\s+(.+)$/.exec(first);
  if (h) {
    const Tag = h[1].length === 3 ? 'h3' : 'h2';
    const rest = lines.slice(1);
    return (
      <Fragment key={key}>
        <Tag className={Tag === 'h2' ? 'pp-prose__h2' : 'pp-prose__h3'}>{inline(h[2])}</Tag>
        {rest.length > 0 && renderBlock({ lines: rest }, `${key}-r`, false)}
      </Fragment>
    );
  }

  const whole = listOf(lines);
  if (whole) return <List key={key} list={whole} />;

  const tail = lines.length > 1 ? listOf(lines.slice(1)) : null;
  if (tail) {
    const body = (
      <>
        <p className="pp-prose__intro">{inline(first)}</p>
        <List list={tail} />
      </>
    );
    return CALLOUT.test(first) ? (
      <Note key={key} label={first}>{body}</Note>
    ) : (
      <div key={key} className="pp-prose__group">{body}</div>
    );
  }

  const text = lines.join('\n');
  const lead = LEAD_IN.exec(text);
  if (lead && lead[1].trim().split(/\s+/).length <= 6) {
    const label = lead[1].trim();
    const para = (
      <p>
        <strong className="pp-prose__label">{inline(label)}:</strong> {inline(lead[2])}
      </p>
    );
    return CALLOUT.test(label) ? (
      <Note key={key} label={label}>{para}</Note>
    ) : (
      <Fragment key={key}>{para}</Fragment>
    );
  }

  return (
    <p key={key} className={isFirst ? 'pp-prose__lead' : undefined} style={{ whiteSpace: 'pre-line' }}>
      {inline(text)}
    </p>
  );
}

export default function ArticleContent({ text }) {
  const items = String(text || '')
    .replace(/\r\n/g, '\n')
    .split(/\n\s*\n/)
    .map((b) => b.trim())
    .filter(Boolean)
    .map(classify)
    // The opening paragraph is always the lead, never part of a fact list.
    .map((it, idx) => (idx === 0 ? { ...it, fact: null } : it));

  const out = [];
  for (let i = 0; i < items.length; i++) {
    // Group runs of 3+ "fact" paragraphs into one scannable list.
    let j = i;
    while (j < items.length && items[j].fact) j++;
    if (j - i >= 3) {
      out.push(
        <ul key={`f${i}`} className="pp-prose__facts">
          {items.slice(i, j).map((it, k) => {
            const subject = it.fact[1].replace(/,\s*$/, ''); // a trailing comma stays in the normal text
            return (
              <li key={k}>
                <strong>{inline(subject)}</strong>{' '}
                {/* The subject is shown as the item heading, so the comma that joined it to the
                    predicate is dropped at that boundary; the wording itself is unchanged. */}
                <span>{inline(it.lines[0].slice(subject.length).replace(/^[,;]?\s*/, ''))}</span>
              </li>
            );
          })}
        </ul>
      );
      i = j - 1;
      continue;
    }
    out.push(renderBlock(items[i], i, i === 0));
  }

  return <div className="pp-prose">{out}</div>;
}
