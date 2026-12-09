import { Link } from 'react-router-dom';
import Brand from './ui/Brand';
import Icon from './ui/Icon';
import { WaveDivider, PawScatter } from './ui/Decor';

const EXPLORE = [
  { to: '/', label: 'Home' },
  { to: '/reports', label: 'Rescue Feed' },
  { to: '/reports/new', label: 'Report an Animal' },
  { to: '/clinics', label: 'Vet Directory' },
  { to: '/guides', label: 'Care Guides' },
];

const ACCOUNT = [
  { to: '/pets', label: 'My Pets' },
  { to: '/my-reports', label: 'My Reports' },
  { to: '/my-volunteering', label: 'My Volunteering' },
  { to: '/profile', label: 'Profile' },
];

const YEAR = new Date().getFullYear();

export default function Footer() {
  return (
    <footer className="pp-footer">
      <WaveDivider position="top" fill="var(--pp-blush-200)" variant="b" />
      <PawScatter
        items={[
          { bottom: '26%', right: '0.75%', size: 44, rotate: 18, opacity: 0.5 },
          { top: '16%', left: '0.75%', size: 34, rotate: -16, opacity: 0.45 },
        ]}
        color="var(--pp-brand-300)"
      />

      <div className="container position-relative">
        <div className="row g-5 pp-footer__grid">
          <div className="col-lg-4 col-md-12">
            <Brand />
            <p className="pp-footer__about">
              A community platform for animal rescue and everyday pet care in Bangladesh — report animals in need,
              coordinate volunteers, and keep your pets’ health on track.
            </p>
            <Link to="/reports/new" className="pp-footer__emergency">
              <span className="pp-footer__emergency-icon">
                <Icon name="siren" size={20} />
              </span>
              <span>
                <strong>Found an animal in distress?</strong>
                <span>File a rescue report so local volunteers can respond.</span>
              </span>
              <Icon name="arrowRight" size={18} className="ms-auto flex-shrink-0" />
            </Link>
          </div>

          <div className="col-6 col-md-4 col-lg-2 offset-lg-1">
            <h3 className="pp-footer__title">Explore</h3>
            <ul className="pp-footer__links">
              {EXPLORE.map((l) => (
                <li key={l.to}>
                  <Link to={l.to}>{l.label}</Link>
                </li>
              ))}
            </ul>
          </div>

          <div className="col-6 col-md-4 col-lg-2">
            <h3 className="pp-footer__title">Your PawPal</h3>
            <ul className="pp-footer__links">
              {ACCOUNT.map((l) => (
                <li key={l.to}>
                  <Link to={l.to}>{l.label}</Link>
                </li>
              ))}
            </ul>
          </div>

          <div className="col-md-4 col-lg-3">
            <h3 className="pp-footer__title">About the Project</h3>
            <ul className="pp-footer__meta">
              <li>
                <Icon name="graduation" size={18} />
                <span>CSE-4113 Internet Programming Lab</span>
              </li>
              <li>
                <Icon name="users" size={18} />
                <span>Team QuadrupleA</span>
              </li>
              <li>
                <Icon name="mapPin" size={18} />
                <span>Department of CSE, University of Dhaka</span>
              </li>
            </ul>
          </div>
        </div>

        <div className="pp-footer__bottom">
          <span>© {YEAR} PawPal — Animal Rescue &amp; Pet Care Management Platform</span>
          <span className="d-inline-flex align-items-center gap-2">
            Made with <Icon name="heart" size={14} className="text-mocha" /> for every paw
          </span>
        </div>
      </div>
    </footer>
  );
}
