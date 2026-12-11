import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AppViewId } from '../types';
import {
  ANDROID_APK_DOWNLOADS,
  useDesktopWebsiteInstall,
} from '../utils/installApp';

interface DesktopInstallButtonProps {
  className?: string;
  label?: string;
}

export const DesktopInstallButton: React.FC<DesktopInstallButtonProps> = ({
  className = 'btn btn-compact desktop-web-only',
  label = 'Instal Aplikasi',
}) => {
  const { canShowDesktopInstall, hasPwaPrompt, triggerPwaInstall } =
    useDesktopWebsiteInstall();
  const [open, setOpen] = useState(false);
  const [pwaNotice, setPwaNotice] = useState('');

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  if (!canShowDesktopInstall) return null;

  const handlePwaInstall = async () => {
    const res = await triggerPwaInstall();
    if (res === 'accepted') {
      setPwaNotice('Aplikasi Web Yuklari berhasil dipasang ke perangkat.');
    } else if (res === 'dismissed') {
      setPwaNotice('Pemasangan Web App dibatalkan. Anda masih bisa mengunduh file APK di bawah.');
    } else {
      setPwaNotice('Gunakan menu browser (ikon pasang di bilah alamat Chrome/Edge) atau unduh APK Android di bawah.');
    }
  };

  return (
    <>
      <button
        type="button"
        className={className}
        onClick={() => {
          setPwaNotice('');
          setOpen(true);
        }}
      >
        {label}
      </button>

      {open &&
        createPortal(
          <div
            className="modal-backdrop"
            role="presentation"
            onClick={(e) => {
              if (e.target === e.currentTarget) setOpen(false);
            }}
          >
            <div
              className="modal-dialog"
              role="dialog"
              aria-modal="true"
              aria-labelledby="install-app-dialog-title"
              style={{ maxWidth: '580px' }}
            >
              <div className="modal-header">
                <h2 id="install-app-dialog-title" className="modal-title">
                  Instal Aplikasi Yuklari (Android APK &amp; Web App)
                </h2>
                <button
                  type="button"
                  className="btn btn-compact"
                  onClick={() => setOpen(false)}
                >
                  Tutup (Esc)
                </button>
              </div>
              <div className="modal-body" style={{ display: 'grid', gap: '16px' }}>
                <div className="inset-box" style={{ display: 'grid', gap: '10px' }}>
                  <div>
                    <strong>1. Unduh Aplikasi Android (.APK v1.1.0)</strong>
                    <p
                      style={{
                        margin: '4px 0 0',
                        fontSize: '0.86rem',
                        color: 'var(--text-secondary)',
                      }}
                    >
                      Pasang langsung di ponsel Android untuk mode offline penuh,
                      dukungan tema gelap SDK 35, dan simpan ekspor GPX/MP4 ke folder Unduhan.
                    </p>
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                    <a
                      href={ANDROID_APK_DOWNLOADS.arm64}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn btn-primary btn-compact"
                      style={{ textDecoration: 'none' }}
                    >
                      Unduh APK (arm64-v8a | 1.2 MB)
                    </a>
                    <a
                      href={ANDROID_APK_DOWNLOADS.universal}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn btn-compact"
                      style={{ textDecoration: 'none' }}
                    >
                      Unduh APK Universal
                    </a>
                    <a
                      href={ANDROID_APK_DOWNLOADS.releasePage}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn btn-compact"
                      style={{ textDecoration: 'none' }}
                    >
                      Halaman Rilis GitHub
                    </a>
                  </div>
                </div>

                <div className="inset-box" style={{ display: 'grid', gap: '10px' }}>
                  <div>
                    <strong>2. Pasang Aplikasi Web (PWA Desktop)</strong>
                    <p
                      style={{
                        margin: '4px 0 0',
                        fontSize: '0.86rem',
                        color: 'var(--text-secondary)',
                      }}
                    >
                      Jalankan Yuklari dalam jendela terpisah di browser Chrome
                      atau Microsoft Edge tanpa membuka tab baru.
                    </p>
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
                    <button
                      type="button"
                      className="btn btn-compact"
                      onClick={handlePwaInstall}
                    >
                      {hasPwaPrompt
                        ? 'Pasang Web App Sekarang'
                        : 'Cara Pasang di Browser'}
                    </button>
                  </div>
                  {pwaNotice && (
                    <p
                      style={{
                        margin: 0,
                        fontSize: '0.84rem',
                        color: 'var(--text-accent)',
                      }}
                    >
                      {pwaNotice}
                    </p>
                  )}
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
};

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
          <DesktopInstallButton className="btn btn-compact desktop-web-only" />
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
