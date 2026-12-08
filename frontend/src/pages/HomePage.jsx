import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiRequest } from '../services/api';
import ReportCard from '../components/ReportCard';
import Icon from '../components/ui/Icon';
import { ArchScene } from '../components/ui/Illustrations';
import { WaveDivider, PawScatter, SectionHeading } from '../components/ui/Decor';
import '../styles/home.css';

const SERVICES = [
  {
    icon: 'shield',
    title: 'Emergency Prioritization',
    text: 'Critical animal cases are prioritized so local volunteers and helpers can respond promptly without delays.',
    to: '/reports',
    cta: 'View rescue feed',
    featured: true,
  },
  {
    icon: 'handHeart',
    title: 'Volunteer Assistance',
    text: 'Structured assistance offers enable transportation, temporary fostering, and clinic coordination without chaotic social feeds.',
    to: '/reports',
    cta: 'Find a case to help',
  },
  {
    icon: 'clipboard',
    title: 'Pet Health Tracking',
    text: 'Digital records for vaccinations, medications, and deworming with automatic due-date alerts.',
    to: '/pets',
    cta: 'Open my pets',
  },
  {
    icon: 'camera',
    title: 'Report an Animal',
    text: 'Add a photo, the location, the animal’s condition and its urgency — your report reaches the feed instantly.',
    to: '/reports/new',
    cta: 'Start a report',
  },
  {
    icon: 'clinic',
    title: 'Vet Directory',
    text: 'Browse clinics by area with opening hours, services, estimated costs and 24/7 emergency availability.',
    to: '/clinics',
    cta: 'Find a clinic',
  },
  {
    icon: 'bell',
    title: 'Care Reminders',
    text: 'Overdue, due-today and upcoming treatments surface automatically, so no booster or dose is missed.',
    to: '/pets',
    cta: 'See reminders',
  },
];

const STEPS = [
  {
    title: 'Report the animal',
    text: 'Share a photo, the location, the animal’s condition and how urgent the situation is.',
  },
  {
    title: 'Prioritized by urgency',
    text: 'Critical cases rise to the top of the rescue feed, so help goes where it is needed most.',
  },
  {
    title: 'Volunteers step in',
    text: 'Community members offer rescue, transportation, temporary shelter, veterinary or financial help.',
  },
  {
    title: 'Tracked to resolution',
    text: 'Timeline updates follow each case from Active to In Progress to Resolved.',
  },
];

function SkeletonCard() {
  return (
    <div className="pp-report-card pp-skeleton" aria-hidden="true">
      <div className="pp-report-card__media" />
      <div className="pp-report-card__body">
        <span className="pp-skeleton__line w-25" />
        <span className="pp-skeleton__line pp-skeleton__line--lg w-75" />
        <span className="pp-skeleton__line" />
        <span className="pp-skeleton__line w-50" />
      </div>
    </div>
  );
}

export default function HomePage() {
  const [reports, setReports] = useState([]);
  const [clinicCount, setClinicCount] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadRecent() {
      try {
        const data = await apiRequest('/api/reports');
        setReports(data.reports || []);
      } catch (err) {
        console.error('Error fetching recent reports:', err);
      } finally {
        setLoading(false);
      }
    }
    async function loadClinics() {
      try {
        const data = await apiRequest('/api/clinics');
        setClinicCount((data.clinics || []).length);
      } catch (err) {
        console.error('Error fetching clinics:', err);
      }
    }
    loadRecent();
    loadClinics();
  }, []);

  const recentReports = reports.slice(0, 3);

  const stats = [
    {
      value: loading ? null : reports.length,
      label: 'Rescue reports filed',
      text: 'Every case logged by the PawPal community, from injured strays to lost pets.',
    },
    {
      value: loading ? null : reports.filter((r) => r.status === 'Resolved').length,
      label: 'Cases resolved',
      text: 'Animals that have been rescued, treated or reunited and marked resolved.',
    },
    {
      value: loading ? null : reports.reduce((sum, r) => sum + Number(r.offers_count || 0), 0),
      label: 'Volunteer offers',
      text: 'Pledges of rescue, transport, shelter, veterinary and financial help.',
    },
    {
      value: clinicCount,
      label: 'Vet clinics listed',
      text: 'Clinics in the directory, including those offering 24/7 emergency care.',
    },
  ];

  return (
    <div className="pp-home">
      {/* ------------------------------------------------------------ Hero */}
      <section className="pp-hero" aria-labelledby="hero-title">
        <PawScatter
          items={[
            { top: '16%', left: '24%', size: 26, rotate: -18, opacity: 0.55 },
            { top: '62%', left: '19%', size: 34, rotate: 12, opacity: 0.5 },
            { top: '22%', right: '23%', size: 30, rotate: 20, opacity: 0.5 },
            { top: '70%', right: '20%', size: 22, rotate: -8, opacity: 0.55 },
          ]}
        />
        <div className="pp-hero__art pp-hero__art--left d-none d-lg-block">
          <ArchScene animal="cat" accent="tl" />
        </div>
        <div className="pp-hero__art pp-hero__art--right d-none d-lg-block">
          <ArchScene animal="dog" accent="br" />
        </div>

        <div className="container position-relative">
          <div className="pp-hero__content">
            <span className="pp-eyebrow">Animal rescue &amp; pet care · Bangladesh</span>
            <h1 id="hero-title" className="pp-hero__title">
              Rescue. Care.
              <br />
              Protect Every Paw.
            </h1>
            <p className="pp-hero__lead">
              PawPal connects animal lovers, responders, and pet owners in Bangladesh. Report injured or stray animals,
              coordinate rescue operations, and manage vital pet care schedules in one centralized platform.
            </p>
            <div className="pp-hero__actions">
              <Link to="/reports/new" className="btn btn-primary btn-lg">
                <Icon name="siren" size={18} />
                Report an Animal
              </Link>
              <Link to="/reports" className="btn btn-outline-dark btn-lg">
                <Icon name="search" size={18} />
                Browse Rescue Feed
              </Link>
            </div>
            <div className="pp-hero__links">
              <Link to="/clinics">
                <Icon name="clinic" size={18} /> Vet Directory
              </Link>
              <span className="pp-dot" aria-hidden="true" />
              <Link to="/pets">
                <Icon name="stethoscope" size={18} /> Pet Health Care
              </Link>
            </div>
          </div>

          <div className="pp-hero__art-mobile d-lg-none" aria-hidden="true">
            <ArchScene animal="cat" accent="tl" />
            <ArchScene animal="dog" accent="br" />
          </div>
        </div>
      </section>

      {/* -------------------------------------------------------- Services */}
      <section className="pp-section pp-services" aria-labelledby="services-title">
        <WaveDivider position="top" fill="var(--pp-blush-200)" />
        <PawScatter
          items={[
            { top: '10%', left: '4%', size: 56, rotate: -20, opacity: 0.35 },
            { bottom: '8%', right: '5%', size: 72, rotate: 16, opacity: 0.3 },
          ]}
          color="var(--pp-brand-400)"
        />
        <div className="container position-relative">
          <SectionHeading eyebrow="What PawPal does" title={<span id="services-title">Care for Every Animal, in One Place</span>}>
            From the first report to a full recovery — and every check-up after — PawPal keeps rescuers, volunteers
            and pet owners working together.
          </SectionHeading>

          <div className="pp-services__grid">
            {SERVICES.map((s) => (
              <Link key={s.title} to={s.to} className={`pp-service ${s.featured ? 'is-featured' : ''}`}>
                <span className="pp-service__icon">
                  <Icon name={s.icon} size={26} strokeWidth={1.5} />
                </span>
                <span className="pp-service__body">
                  <span className="pp-service__title">{s.title}</span>
                  <span className="pp-service__text">{s.text}</span>
                  <span className="pp-service__cta">
                    {s.cta} <Icon name="arrowRight" size={15} />
                  </span>
                </span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* ---------------------------------------------------- Recent feed */}
      <section className="pp-section pp-recent" aria-labelledby="recent-title">
        <div className="container">
          <div className="pp-recent__head">
            <SectionHeading
              align="start"
              eyebrow="Live from the rescue feed"
              title={<span id="recent-title">Recent Rescue Reports</span>}
            />
            <Link to="/reports" className="btn btn-outline-dark">
              View All Reports <Icon name="arrowRight" size={16} />
            </Link>
          </div>

          {loading ? (
            <div className="pp-recent__grid">
              <SkeletonCard />
              <SkeletonCard />
              <SkeletonCard />
            </div>
          ) : recentReports.length === 0 ? (
            <div className="pp-empty">
              <span className="pp-empty__icon">
                <Icon name="paw" size={28} />
              </span>
              <h3 className="pp-empty__title">No active rescue reports submitted yet.</h3>
              <p className="pp-empty__text">When someone reports an animal in need, it will appear here.</p>
              <Link to="/reports/new" className="btn btn-primary">
                Report an Animal
              </Link>
            </div>
          ) : (
            <div className="pp-recent__grid">
              {recentReports.map((report) => (
                <ReportCard key={report.id} report={report} />
              ))}
            </div>
          )}
        </div>
      </section>

      {/* ---------------------------------------------------------- Impact */}
      <section className="pp-section pp-impact" aria-labelledby="impact-title">
        <WaveDivider position="top" fill="var(--pp-blush-200)" variant="b" />
        <div className="container position-relative">
          <div className="row align-items-center g-5">
            <div className="col-lg-5">
              <div className="pp-impact__art">
                <ArchScene animal="cat" accent="tr" className="pp-arch--wide" />
              </div>
            </div>
            <div className="col-lg-7">
              <SectionHeading
                align="start"
                eyebrow="Community impact"
                title={<span id="impact-title">Small Acts, Real Rescues</span>}
              >
                Live figures from the PawPal platform — every number is a neighbour who chose to help.
              </SectionHeading>

              <dl className="pp-stats">
                {stats.map((s) => (
                  <div key={s.label} className="pp-stat">
                    <dt className="pp-stat__value">{s.value === null ? '—' : s.value}</dt>
                    <dd className="pp-stat__body">
                      <span className="pp-stat__label">{s.label}</span>
                      <span className="pp-stat__text">{s.text}</span>
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
          </div>
        </div>
      </section>

      {/* ---------------------------------------------------- How it works */}
      <section className="pp-section pp-steps" aria-labelledby="steps-title">
        <div className="container">
          <div className="row g-5 align-items-center">
            <div className="col-lg-5">
              <SectionHeading
                align="start"
                eyebrow="How a rescue works"
                title={<span id="steps-title">From First Sighting to Safe Paws</span>}
              >
                A clear, shared workflow replaces scattered social-media posts — so nobody wonders whether help is on
                the way.
              </SectionHeading>
              <div className="pp-steps__art d-none d-lg-block">
                <ArchScene animal="dog" accent="tl" />
              </div>
            </div>
            <div className="col-lg-6 offset-lg-1">
              <ol className="pp-timeline">
                {STEPS.map((step, i) => (
                  <li key={step.title} className="pp-timeline__item">
                    <span className="pp-timeline__num">{i + 1}</span>
                    <div>
                      <h3 className="pp-timeline__title">{step.title}</h3>
                      <p className="pp-timeline__text">{step.text}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </div>
      </section>

      {/* ------------------------------------------------------------- CTA */}
      <section className="pp-cta-wrap" aria-labelledby="cta-title">
        <div className="container">
          <div className="pp-cta">
            <PawScatter
              items={[
                { top: '14%', left: '46%', size: 40, rotate: -14, opacity: 0.18 },
                { bottom: '12%', left: '58%', size: 28, rotate: 18, opacity: 0.16 },
                { top: '10%', right: '4%', size: 56, rotate: 22, opacity: 0.14 },
              ]}
              color="#fff"
            />
            <div className="pp-cta__content">
              <h2 id="cta-title" className="pp-cta__title">
                Spotted an Animal That Needs Help?
              </h2>
              <p className="pp-cta__text">
                It takes a minute to file a report — and it could be the reason a frightened animal gets home safely.
              </p>
              <div className="d-flex flex-wrap gap-3">
                <Link to="/reports/new" className="btn btn-light btn-lg">
                  <Icon name="siren" size={18} /> Report an Animal
                </Link>
                <Link to="/clinics" className="btn btn-outline-light btn-lg">
                  Find a Vet
                </Link>
              </div>
            </div>
            <div className="pp-cta__art" aria-hidden="true">
              <ArchScene animal="dog" accent="tr" className="pp-arch--on-dark" />
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
