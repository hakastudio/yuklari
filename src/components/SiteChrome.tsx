import React, { useEffect, useState } from 'react';
import { AppViewId } from '../types';

interface SiteHeaderProps {
  activeView: AppViewId;
  onNavigate: (view: AppViewId) => void;
}

const SITE_NAV_ITEMS: Array<{
  id: AppViewId;
  label: string;
  matchGroup?: AppViewId[];
}> = [
  { id: 'beranda', label: 'Beranda' },
  { id: 'tentang', label: 'Tentang' },
  { id: 'panduan', label: 'Panduan & FAQ' },
  {
    id: 'legal-syarat',
    label: 'Legal',
    matchGroup: ['legal-syarat', 'legal-privasi', 'legal-keselamatan'],
  },
  { id: 'kontak', label: 'Kontak' },
];

export const SiteHeader: React.FC<SiteHeaderProps> = ({
  activeView,
  onNavigate,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [menuOpen]);

  const handleNav = (view: AppViewId) => {
    setMenuOpen(false);
    onNavigate(view);
  };

  return (
    <header className="site-header">
      <div className="site-header-inner">
        <button
          type="button"
          className="site-brand-btn"
          onClick={() => handleNav('beranda')}
          aria-label="Kembali ke Beranda Yuklari"
        >
          <img
            src="/yuklari-logo-dark.png"
            alt="YUKLARI"
            className="brand-logo-img compact"
            width={140}
            height={41}
          />
        </button>

        <nav aria-label="Navigasi situs utama">
          <ul className="site-nav-links">
            {SITE_NAV_ITEMS.map((item) => {
              const isActive = item.matchGroup
                ? item.matchGroup.includes(activeView)
                : activeView === item.id;
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    className="site-nav-btn"
                    aria-current={isActive ? 'page' : undefined}
                    onClick={() => handleNav(item.id)}
                  >
                    {item.label}
                  </button>
                </li>
              );
            })}
          </ul>
        </nav>

        <div className="site-header-actions">
          <button
            type="button"
            className="btn btn-primary btn-compact site-header-desktop-cta"
            onClick={() => handleNav('database-gpx')}
          >
            {['beranda', 'tentang', 'panduan', 'legal-syarat', 'legal-privasi', 'legal-keselamatan', 'kontak'].includes(activeView)
              ? 'Buka Ruang Alat'
              : 'Ruang Alat'}
          </button>

          <button
            type="button"
            className={`btn site-mobile-menu-btn ${menuOpen ? 'is-open' : ''}`}
            aria-expanded={menuOpen}
            aria-controls="site-mobile-nav-panel"
            aria-label={menuOpen ? 'Tutup menu navigasi' : 'Buka menu navigasi'}
            title={menuOpen ? 'Tutup Menu' : 'Menu Situs'}
            onClick={() => setMenuOpen((prev) => !prev)}
          >
            <span className="hamburger-lines" aria-hidden="true">
              <span className="hamburger-line hamburger-line-top" />
              <span className="hamburger-line hamburger-line-mid" />
              <span className="hamburger-line hamburger-line-bot" />
            </span>
          </button>
        </div>
      </div>

      <div
        id="site-mobile-nav-panel"
        className={`site-mobile-panel ${menuOpen ? 'open' : ''}`}
      >
        {SITE_NAV_ITEMS.map((item) => {
          const isActive = item.matchGroup
            ? item.matchGroup.includes(activeView)
            : activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              className="tool-nav-btn"
              aria-current={isActive ? 'page' : undefined}
              onClick={() => handleNav(item.id)}
            >
              {item.label}
            </button>
          );
        })}
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => handleNav('database-gpx')}
        >
          Buka Ruang Alat (10 Perangkat)
        </button>
      </div>
    </header>
  );
};

interface SiteFooterProps {
  onNavigate: (view: AppViewId) => void;
}

const FOOTER_LINKS: Array<{ id: AppViewId; label: string }> = [
  { id: 'tentang', label: 'Tentang' },
  { id: 'panduan', label: 'Panduan' },
  { id: 'legal-syarat', label: 'Syarat' },
  { id: 'legal-privasi', label: 'Privasi' },
  { id: 'legal-keselamatan', label: 'Keselamatan' },
  { id: 'kontak', label: 'Kontak' },
];

export const SiteFooter: React.FC<SiteFooterProps> = ({ onNavigate }) => {
  return (
    <footer className="site-footer">
      <div className="site-footer-min">
        <div className="site-footer-brand">
          <img
            src="/yuklari-logo-dark.png"
            alt="YUKLARI"
            className="brand-logo-img compact"
            width={118}
            height={35}
          />
          <span className="site-footer-tagline">
            Road, Trail &amp; Trekking Tools Indonesia
          </span>
        </div>

        <nav aria-label="Tautan ringkas footer">
          <ul className="site-footer-inline-links">
            {FOOTER_LINKS.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  className="footer-min-link"
                  onClick={() => onNavigate(item.id)}
                >
                  {item.label}
                </button>
              </li>
            ))}
          </ul>
        </nav>
      </div>

      <div className="site-footer-bottom">
        <span>&copy; 2026 yuklari</span>
        <span>Road, Trail, Track &amp; Trekking Nusantara</span>
      </div>
    </footer>
  );
};
