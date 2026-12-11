import React, { useEffect, useState } from 'react';
import {
  AppViewId,
  CalendarSession,
  GpxRouteItem,
  SitePageId,
  ToolId,
} from './types';
import { SAMPLE_ROUTES } from './data/sampleRoutes';
import { DatabaseGpxTool } from './components/DatabaseGpxTool';
import { BuatRuteTool } from './components/BuatRuteTool';
import { RunningCalculatorTool } from './components/RunningCalculatorTool';
import { BuatProgramLariTool } from './components/BuatProgramLariTool';
import { SmartMileageBuilderTool } from './components/SmartMileageBuilderTool';
import { FormAnalisisTool } from './components/FormAnalisisTool';
import { RunningCalendarProTool } from './components/RunningCalendarProTool';
import { CoachTrackmasterTool } from './components/CoachTrackmasterTool';
import { RaceMasterTool } from './components/RaceMasterTool';
import { AnimasiLariTool } from './components/AnimasiLariTool';
import { SiteFooter, SiteHeader } from './components/SiteChrome';
import { BerandaPage } from './components/BerandaPage';
import {
  ContactDraft,
  KontakPage,
  LegalPage,
  PanduanPage,
  TentangPage,
} from './components/WebsiteInfoPages';
import { useScrollMotion } from './utils/useScrollMotion';

const SITE_PAGES: SitePageId[] = [
  'beranda',
  'tentang',
  'panduan',
  'legal-syarat',
  'legal-privasi',
  'legal-keselamatan',
  'kontak',
];

const TOOL_MENU: Array<{ id: ToolId; label: string }> = [
  { id: 'database-gpx', label: 'Database GPX' },
  { id: 'buat-rute', label: 'Buat Rute Lari' },
  { id: 'animasi-lari', label: 'Animasi Lari MP4' },
  { id: 'running-calculator', label: 'Running Calculator' },
  { id: 'program-lari', label: 'Buat Program Lari' },
  { id: 'mileage-builder', label: 'Smart Mileage Builder' },
  { id: 'form-analisis', label: 'Form Analisis' },
  { id: 'calendar-pro', label: 'Running Calendar Pro' },
  { id: 'coach-trackmaster', label: 'Coach Trackmaster' },
  { id: 'race-master', label: 'Race Master' },
];

const INITIAL_CALENDAR: CalendarSession[] = [
  {
    id: 'init-1',
    date: '2026-12-12',
    title: 'Tempo Road Run Pagi 8K',
    discipline: 'ROAD',
    distanceKm: 8,
    elevGainM: 45,
    notes: 'Pemanasan 2 km Z2 + 4 km Tempo Z3 + pendinginan 2 km.',
    completed: false,
  },
  {
    id: 'init-2',
    date: '2026-12-13',
    title: 'Long Trail Bukit Tunggul',
    discipline: 'TRAIL',
    distanceKm: 14.5,
    elevGainM: 520,
    notes: 'Uji softflask 2x500 ml dan latihan power hiking tanjakan.',
    completed: false,
  },
  {
    id: 'init-3',
    date: '2026-12-20',
    title: 'Simulasi Trekking Beban Carrier 10 kg',
    discipline: 'TREK',
    distanceKm: 9.2,
    elevGainM: 980,
    notes: 'Persiapan pendakian akhir tahun, fokus setelan hip-belt.',
    completed: false,
  },
];

function isSitePage(view: AppViewId): view is SitePageId {
  return (SITE_PAGES as string[]).includes(view);
}

function readViewFromHash(): AppViewId {
  const raw = window.location.hash.replace('#', '') as AppViewId;
  if (
    (SITE_PAGES as string[]).includes(raw) ||
    TOOL_MENU.some((t) => t.id === raw)
  ) {
    return raw;
  }
  return 'beranda';
}

export const App: React.FC = () => {
  const [activeView, setActiveView] = useState<AppViewId>(() =>
    readViewFromHash()
  );
  const [toolSwitcherOpen, setToolSwitcherOpen] = useState<boolean>(false);
  const { contourRef, progressRef } = useScrollMotion(activeView);

  const [routes, setRoutes] = useState<GpxRouteItem[]>(() => {
    try {
      for (const key of [
        'yuklari-routes-v4',
        'yuklari-routes-v3',
        'yuklari-routes-v2',
      ]) {
        const raw = localStorage.getItem(key);
        if (raw) {
          const parsed = JSON.parse(raw) as GpxRouteItem[];
          const customOnly = parsed.filter((r) => !r.isSample);
          return [...customOnly, ...SAMPLE_ROUTES];
        }
      }
    } catch {
      // Fallback to sample routes
    }
    return SAMPLE_ROUTES;
  });

  const [calendarSessions, setCalendarSessions] = useState<CalendarSession[]>(
    () => {
      try {
        const saved = localStorage.getItem('yuklari-calendar-v1');
        if (saved) return JSON.parse(saved) as CalendarSession[];
      } catch {
        // Fallback
      }
      return INITIAL_CALENDAR;
    }
  );

  const [contactDrafts, setContactDrafts] = useState<ContactDraft[]>(() => {
    try {
      const saved = localStorage.getItem('yuklari-contact-drafts-v1');
      if (saved) return JSON.parse(saved) as ContactDraft[];
    } catch {
      // Fallback
    }
    return [];
  });

  const [raceMasterRoute, setRaceMasterRoute] = useState<GpxRouteItem | null>(
    null
  );
  const [animatorRoute, setAnimatorRoute] = useState<GpxRouteItem | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem('yuklari-routes-v4', JSON.stringify(routes));
    } catch {
      // Ignore quota errors
    }
  }, [routes]);

  useEffect(() => {
    try {
      localStorage.setItem(
        'yuklari-calendar-v1',
        JSON.stringify(calendarSessions)
      );
    } catch {
      // Ignore quota errors
    }
  }, [calendarSessions]);

  useEffect(() => {
    try {
      localStorage.setItem(
        'yuklari-contact-drafts-v1',
        JSON.stringify(contactDrafts)
      );
    } catch {
      // Ignore quota errors
    }
  }, [contactDrafts]);

  useEffect(() => {
    const onHashChange = () => {
      setActiveView(readViewFromHash());
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  useEffect(() => {
    if (!toolSwitcherOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setToolSwitcherOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [toolSwitcherOpen]);

  useEffect(() => {
    window.__yuklariHandleAndroidBack = () => {
      const openDialogCloseBtn = document.querySelector<HTMLButtonElement>(
        '[role="dialog"] button'
      );
      if (openDialogCloseBtn) {
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
        return 'handled';
      }
      if (toolSwitcherOpen) {
        setToolSwitcherOpen(false);
        return 'handled';
      }
      if (activeView !== 'beranda') {
        const nextView: AppViewId = isSitePage(activeView)
          ? 'beranda'
          : activeView === 'database-gpx'
            ? 'beranda'
            : 'database-gpx';
        setActiveView(nextView);
        window.location.hash = nextView;
        window.scrollTo({ top: 0, behavior: 'auto' });
        return 'handled';
      }
      return 'exit';
    };
    return () => {
      delete window.__yuklariHandleAndroidBack;
    };
  }, [activeView, toolSwitcherOpen]);

  const navigateTo = (id: AppViewId) => {
    setActiveView(id);
    window.location.hash = id;
    setToolSwitcherOpen(false);
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const handleClearLocalData = () => {
    localStorage.removeItem('yuklari-routes-v2');
    localStorage.removeItem('yuklari-calendar-v1');
    localStorage.removeItem('yuklari-contact-drafts-v1');
    setRoutes(SAMPLE_ROUTES);
    setCalendarSessions(INITIAL_CALENDAR);
    setContactDrafts([]);
  };

  const activeToolObj = TOOL_MENU.find((t) => t.id === activeView);

  return (
    <>
      <div
        ref={contourRef}
        className="topo-contour-backdrop"
        aria-hidden="true"
      />
      <div className="scroll-progress-track" aria-hidden="true">
        <div ref={progressRef} className="scroll-progress-fill" />
      </div>

      <a href="#main-workspace" className="skip-link">
        Langsung ke konten utama
      </a>

      <SiteHeader activeView={activeView} onNavigate={navigateTo} />

      {/* Clean Top Workspace Tool Bar (replaces cramped side rail) */}
      {!isSitePage(activeView) && (
        <section
          className="workspace-tool-bar"
          aria-label="Pilih alat olahraga Yuklari"
        >
          <div className="workspace-tool-bar-inner">
            <div className="workspace-tool-mobile-row">
              <div style={{ fontSize: '0.88rem', fontWeight: 600 }}>
                <span style={{ color: 'var(--text-muted)' }}>Alat Aktif: </span>
                <span style={{ color: 'var(--text-accent)' }}>
                  {activeToolObj?.label ?? 'Ruang Alat'}
                </span>
              </div>
              <button
                type="button"
                className="btn btn-compact"
                aria-expanded={toolSwitcherOpen}
                aria-controls="yuklari-top-tools-grid"
                onClick={() => setToolSwitcherOpen((prev) => !prev)}
              >
                {toolSwitcherOpen ? 'Tutup Daftar Alat' : 'Ganti Alat (10)'}
              </button>
            </div>

            <nav
              id="yuklari-top-tools-grid"
              aria-label="Menu 10 alat olahraga"
              className={`workspace-tools-grid ${
                toolSwitcherOpen ? 'mobile-open' : ''
              }`}
            >
              {TOOL_MENU.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className="workspace-tool-tab"
                  aria-current={activeView === item.id ? 'page' : undefined}
                  onClick={() => navigateTo(item.id)}
                >
                  {item.label}
                </button>
              ))}
            </nav>
          </div>
        </section>
      )}

      <main
        id="main-workspace"
        className={isSitePage(activeView) ? 'site-container' : 'workspace-main'}
        tabIndex={-1}
      >
        {activeView === 'beranda' && (
          <BerandaPage
            routes={routes}
            onNavigate={navigateTo}
            onOpenRouteInAnimator={(route) => {
              setAnimatorRoute(route);
              navigateTo('animasi-lari');
            }}
          />
        )}

        {activeView === 'tentang' && <TentangPage onNavigate={navigateTo} />}

        {activeView === 'panduan' && <PanduanPage onNavigate={navigateTo} />}

        {(activeView === 'legal-syarat' ||
          activeView === 'legal-privasi' ||
          activeView === 'legal-keselamatan') && (
          <LegalPage
            activeDoc={activeView}
            onSelectDoc={(doc) => navigateTo(doc)}
            onClearLocalData={handleClearLocalData}
            onNavigate={navigateTo}
          />
        )}

        {activeView === 'kontak' && (
          <KontakPage
            drafts={contactDrafts}
            onSaveDraft={(d) => setContactDrafts((prev) => [d, ...prev])}
            onDeleteDraft={(id) =>
              setContactDrafts((prev) => prev.filter((item) => item.id !== id))
            }
          />
        )}

        {activeView === 'database-gpx' && (
          <DatabaseGpxTool
            routes={routes}
            onAddRoute={(newRoute) => setRoutes((prev) => [newRoute, ...prev])}
            onUpdateRoute={(updated) =>
              setRoutes((prev) =>
                prev.map((r) => (r.id === updated.id ? updated : r))
              )
            }
            onClearSamples={() =>
              setRoutes((prev) => prev.filter((r) => !r.isSample))
            }
            onRestoreSamples={() =>
              setRoutes((prev) => {
                const nonSamples = prev.filter((r) => !r.isSample);
                return [...nonSamples, ...SAMPLE_ROUTES];
              })
            }
            onSendToRaceMaster={(route) => {
              setRaceMasterRoute(route);
              navigateTo('race-master');
            }}
            onSendToAnimator={(route) => {
              setAnimatorRoute(route);
              navigateTo('animasi-lari');
            }}
            onNavigateToBuilder={() => navigateTo('buat-rute')}
          />
        )}

        {activeView === 'buat-rute' && (
          <BuatRuteTool
            onSaveToDatabase={(newRoute) => {
              setRoutes((prev) => [newRoute, ...prev]);
            }}
          />
        )}

        {activeView === 'animasi-lari' && (
          <AnimasiLariTool
            routes={routes}
            initialRoute={animatorRoute}
            onSaveRecordedRoute={(recRoute) => {
              setRoutes((prev) => [recRoute, ...prev]);
            }}
          />
        )}

        {activeView === 'running-calculator' && <RunningCalculatorTool />}

        {activeView === 'program-lari' && (
          <BuatProgramLariTool
            onImportToCalendar={(newSessions) => {
              setCalendarSessions((prev) => [...prev, ...newSessions]);
            }}
          />
        )}

        {activeView === 'mileage-builder' && <SmartMileageBuilderTool />}

        {activeView === 'form-analisis' && <FormAnalisisTool />}

        {activeView === 'calendar-pro' && (
          <RunningCalendarProTool
            sessions={calendarSessions}
            onAddSession={(s) => setCalendarSessions((prev) => [...prev, s])}
            onToggleComplete={(id) =>
              setCalendarSessions((prev) =>
                prev.map((s) =>
                  s.id === id ? { ...s, completed: !s.completed } : s
                )
              )
            }
            onDeleteSession={(id) =>
              setCalendarSessions((prev) => prev.filter((s) => s.id !== id))
            }
            onGoToProgramGenerator={() => navigateTo('program-lari')}
          />
        )}

        {activeView === 'coach-trackmaster' && <CoachTrackmasterTool />}

        {activeView === 'race-master' && (
          <RaceMasterTool importedRoute={raceMasterRoute} />
        )}
      </main>

      <SiteFooter onNavigate={navigateTo} />
    </>
  );
};
