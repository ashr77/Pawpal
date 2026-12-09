import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import Brand from './ui/Brand';
import Icon from './ui/Icon';

const PRIMARY_LINKS = [
  { to: '/', label: 'Home', end: true },
  { to: '/reports', label: 'Rescue Feed', end: true },
  { to: '/clinics', label: 'Vet Directory' },
  { to: '/guides', label: 'Care Guides' },
];

const AUTH_LINKS = [{ to: '/pets', label: 'My Pets' }];

const ACCOUNT_LINKS = [
  { to: '/profile', label: 'My Profile', icon: 'user' },
  { to: '/my-reports', label: 'My Reports', icon: 'clipboard' },
  { to: '/my-volunteering', label: 'My Volunteering', icon: 'handHeart' },
  { to: '/pets', label: 'My Pets', icon: 'paw' },
];

function initials(name = '') {
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join('');
}

function SearchForm({ className = '', inputId, onSubmitted }) {
  const navigate = useNavigate();
  const [term, setTerm] = useState('');

  const submit = (e) => {
    e.preventDefault();
    const q = term.trim();
    navigate(q ? `/reports?search=${encodeURIComponent(q)}` : '/reports');
    setTerm('');
    onSubmitted?.();
  };

  return (
    <form role="search" className={`pp-search ${className}`} onSubmit={submit}>
      <label htmlFor={inputId} className="visually-hidden">
        Search rescue reports
      </label>
      <input
        id={inputId}
        type="search"
        value={term}
        onChange={(e) => setTerm(e.target.value)}
        placeholder="Search rescues…"
        autoComplete="off"
      />
      <button type="submit" aria-label="Search">
        <Icon name="search" size={16} />
      </button>
    </form>
  );
}

export default function Navbar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const menuRef = useRef(null);

  const isAdmin = user?.role === 'ADMIN';
  const links = user
    ? [...PRIMARY_LINKS, ...AUTH_LINKS, ...(isAdmin ? [{ to: '/admin', label: 'Admin' }] : [])]
    : PRIMARY_LINKS;

  // Close menus whenever the route changes (state adjusted during render, per React docs)
  const routeKey = location.pathname + location.search;
  const [lastRouteKey, setLastRouteKey] = useState(routeKey);
  if (routeKey !== lastRouteKey) {
    setLastRouteKey(routeKey);
    setMobileOpen(false);
    setMenuOpen(false);
  }

  // Elevate header once the page scrolls
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Lock body scroll while the mobile drawer is open
  useEffect(() => {
    document.body.style.overflow = mobileOpen ? 'hidden' : '';
    return () => {
      document.body.style.overflow = '';
    };
  }, [mobileOpen]);

  // Escape closes everything; outside click closes the account menu
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') {
        setMobileOpen(false);
        setMenuOpen(false);
      }
    };
    const onClick = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) setMenuOpen(false);
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onClick);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onClick);
    };
  }, []);

  // Close the drawer if the viewport grows past the desktop breakpoint
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 992px)');
    const onChange = (e) => e.matches && setMobileOpen(false);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const handleLogout = async () => {
    setMenuOpen(false);
    setMobileOpen(false);
    await logout();
    navigate('/login');
  };

  return (
    <header className={`pp-header ${scrolled ? 'is-scrolled' : ''}`}>
      <a href="#main-content" className="visually-hidden-focusable">
        Skip to content
      </a>
      <div className="container pp-header__inner">
        <Brand />

        <nav className="pp-nav d-none d-lg-flex" aria-label="Main">
          {links.map((l) => (
            <NavLink key={l.to} to={l.to} end={l.end} className="pp-nav__link">
              {l.label}
            </NavLink>
          ))}
        </nav>

        <div className="pp-header__actions">
          {/* Shown from 1400px: with Care Guides (+ Admin) in the nav there is no room below that. */}
          <SearchForm className="d-none d-xxl-flex" inputId="pp-search-desktop" />

          {user ? (
            <>
              <Link to="/reports/new" className="btn btn-primary btn-sm pp-header__cta d-none d-md-inline-flex">
                <Icon name="plus" size={16} strokeWidth={2} />
                Report Animal
              </Link>

              <div className="pp-account d-none d-lg-block" ref={menuRef}>
                <button
                  type="button"
                  className="pp-account__trigger"
                  aria-haspopup="menu"
                  aria-expanded={menuOpen}
                  aria-controls="pp-account-menu"
                  onClick={() => setMenuOpen((o) => !o)}
                >
                  <span className="pp-avatar" aria-hidden="true">
                    {initials(user.name) || <Icon name="user" size={16} />}
                  </span>
                  <span className="pp-account__name">{user.name?.split(' ')[0]}</span>
                  {isAdmin && <span className="pp-admin-chip">Admin</span>}
                  <Icon name="chevronDown" size={16} className={`pp-account__chev ${menuOpen ? 'is-open' : ''}`} />
                </button>

                {menuOpen && (
                  <div className="pp-menu" id="pp-account-menu" role="menu" aria-label="Account">
                    <div className="pp-menu__head">
                      <span className="pp-avatar pp-avatar--lg" aria-hidden="true">
                        {initials(user.name)}
                      </span>
                      <div className="min-w-0">
                        <div className="pp-menu__name">
                          {user.name} {isAdmin && <span className="pp-admin-chip">Admin</span>}
                        </div>
                        <div className="pp-menu__email">{user.email}</div>
                      </div>
                    </div>
                    {ACCOUNT_LINKS.map((l) => (
                      <Link key={l.to} to={l.to} role="menuitem" className="pp-menu__item">
                        <Icon name={l.icon} size={18} />
                        {l.label}
                      </Link>
                    ))}
                    <div className="pp-menu__sep" />
                    <button type="button" role="menuitem" className="pp-menu__item pp-menu__item--danger" onClick={handleLogout}>
                      <Icon name="logout" size={18} />
                      Logout
                    </button>
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="d-none d-lg-flex align-items-center gap-2">
              <Link to="/login" className="btn btn-link btn-sm pp-header__login">
                Login
              </Link>
              <Link to="/register" className="btn btn-primary btn-sm">
                Register
              </Link>
            </div>
          )}

          <button
            type="button"
            className="pp-burger d-lg-none"
            aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={mobileOpen}
            aria-controls="pp-mobile-nav"
            onClick={() => setMobileOpen((o) => !o)}
          >
            <Icon name={mobileOpen ? 'close' : 'menu'} size={22} />
          </button>
        </div>
      </div>

      {/* Mobile / tablet drawer */}
      <div
        className={`pp-drawer-backdrop d-lg-none ${mobileOpen ? 'is-open' : ''}`}
        onClick={() => setMobileOpen(false)}
        aria-hidden="true"
      />
      <div
        id="pp-mobile-nav"
        className={`pp-drawer d-lg-none ${mobileOpen ? 'is-open' : ''}`}
        aria-hidden={!mobileOpen}
        inert={!mobileOpen}
      >
        <SearchForm className="pp-search--block" inputId="pp-search-mobile" />

        <nav aria-label="Mobile" className="pp-drawer__nav">
          {links.map((l) => (
            <NavLink key={l.to} to={l.to} end={l.end} className="pp-drawer__link">
              {l.label}
              <Icon name="chevronRight" size={18} />
            </NavLink>
          ))}
        </nav>

        {user ? (
          <>
            <div className="pp-drawer__user">
              <span className="pp-avatar pp-avatar--lg" aria-hidden="true">
                {initials(user.name)}
              </span>
              <div className="min-w-0">
                <div className="pp-menu__name">
                  {user.name} {isAdmin && <span className="pp-admin-chip">Admin</span>}
                </div>
                <div className="pp-menu__email">{user.email}</div>
              </div>
            </div>
            <nav aria-label="Account" className="pp-drawer__nav pp-drawer__nav--sub">
              {ACCOUNT_LINKS.filter((l) => l.to !== '/pets').map((l) => (
                <NavLink key={l.to} to={l.to} className="pp-drawer__link">
                  <span className="d-inline-flex align-items-center gap-2">
                    <Icon name={l.icon} size={18} />
                    {l.label}
                  </span>
                </NavLink>
              ))}
            </nav>
            <div className="pp-drawer__actions">
              <Link to="/reports/new" className="btn btn-primary">
                <Icon name="plus" size={16} strokeWidth={2} /> Report Animal
              </Link>
              <button type="button" onClick={handleLogout} className="btn btn-outline-danger">
                <Icon name="logout" size={16} /> Logout
              </button>
            </div>
          </>
        ) : (
          <div className="pp-drawer__actions">
            <Link to="/register" className="btn btn-primary">
              Create an account
            </Link>
            <Link to="/login" className="btn btn-outline-dark">
              Login
            </Link>
          </div>
        )}
      </div>
    </header>
  );
}
