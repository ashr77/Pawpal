import { Link } from 'react-router-dom';
import { PawGlyph } from './Icon';

// PawPal wordmark: mocha tile with paw glyph + serif logotype.
export default function Brand({ to = '/', inverse = false, onClick }) {
  return (
    <Link to={to} className={`pp-brand ${inverse ? 'pp-brand--inverse' : ''}`} onClick={onClick} aria-label="PawPal home">
      <span className="pp-brand__mark" aria-hidden="true">
        <PawGlyph size={18} />
      </span>
      <span className="pp-brand__word">PawPal</span>
    </Link>
  );
}
