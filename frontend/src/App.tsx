import { NavLink, Link, Route, Routes, useLocation } from 'react-router-dom';
import { getMeta } from './data';
import { formatDateTime } from './format';
import { useAsync } from './hooks';
import { useTheme } from './theme';
import type { Meta } from './types';
import { ErrorState, LoadingState } from './components/UI';
import { OverviewPage } from './pages/OverviewPage';
import { PairPage } from './pages/PairPage';
import { LeadLagPage } from './pages/LeadLagPage';
import { EventsPage } from './pages/EventsPage';
import { BigMovesPage } from './pages/BigMovesPage';
import { AboutPage } from './pages/AboutPage';
import { NotFoundPage } from './pages/NotFoundPage';

function AppShell({ meta }: { meta: Meta }) {
  const { theme, toggleTheme } = useTheme();
  const location = useLocation();
  const defaultPair = meta.assets.length >= 2
    ? `/pair/${meta.assets[0].symbol}/${meta.assets[1].symbol}`
    : '/';
  const navigation = [
    { to: '/', label: 'Overview', end: true },
    { to: defaultPair, label: 'Pair view', match: '/pair/' },
    { to: '/lead-lag', label: 'Lead-lag' },
    { to: '/events', label: 'Event studies' },
    { to: '/big-moves', label: 'Big moves', match: '/big-moves' },
    { to: '/about', label: 'About' },
  ];

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content">Skip to content</a>
      <header className="site-header">
        <div className="header-inner">
          <Link to="/" className="brand" aria-label="Commodity relationships home">
            <span className="brand-mark" aria-hidden="true">CR</span>
            <span>Commodity<br /><strong>relationships</strong></span>
          </Link>
          <div className="header-tools">
            <span className="history-label">Historical data explorer</span>
            <button
              type="button"
              className="theme-toggle"
              onClick={toggleTheme}
              aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} theme`}
            >
              <span aria-hidden="true" className="theme-icon" />
              {theme === 'light' ? 'Dark' : 'Light'}
            </button>
          </div>
        </div>
        <nav className="main-nav" aria-label="Main navigation">
          <div className="nav-inner">
            {navigation.map((item) => (
              <NavLink
                key={item.label}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  isActive || (item.match && location.pathname.startsWith(item.match)) ? 'active' : ''
                }
              >
                {item.label}
              </NavLink>
            ))}
          </div>
        </nav>
      </header>

      {meta.synthetic && (
        <div className="sample-notice" role="note">
          <strong>Sample data</strong>
          <span>Synthetic values are shown to demonstrate the interface.</span>
        </div>
      )}

      <main id="main-content" className="main-content">
        <Routes>
          <Route path="/" element={<OverviewPage meta={meta} />} />
          <Route path="/pair/:assetA/:assetB" element={<PairPage meta={meta} />} />
          <Route path="/lead-lag" element={<LeadLagPage meta={meta} />} />
          <Route path="/events" element={<EventsPage meta={meta} />} />
          <Route path="/big-moves" element={<BigMovesPage meta={meta} />} />
          <Route path="/big-moves/:symbol" element={<BigMovesPage meta={meta} />} />
          <Route path="/about" element={<AboutPage meta={meta} />} />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </main>

      <footer className="site-footer">
        <div>
          <p>A descriptive view of historical co-movement and selected events.</p>
          <p className="footer-meta">Dataset generated {formatDateTime(meta.generated_at)} · Schema v{meta.schema_version}</p>
        </div>
        <Link to="/about">How to read the data</Link>
      </footer>
    </div>
  );
}

export default function App() {
  const { data: meta, error, loading, retry } = useAsync(getMeta, []);

  if (loading) {
    return <main className="app-loading"><LoadingState label="Loading dataset metadata" /></main>;
  }
  if (error || !meta) {
    return <main className="app-loading"><ErrorState message={error ?? 'Metadata is unavailable.'} retry={retry} /></main>;
  }
  return <AppShell meta={meta} />;
}
