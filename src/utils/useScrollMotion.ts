import { useEffect, useRef } from 'react';
import { AppViewId } from '../types';

const REVEAL_SELECTOR = [
  '.hero-split > div',
  '.section-heading',
  '.section-sub',
  '.discipline-split',
  '.prose-card',
  '.faq-item',
  '.tool-directory-row',
  '.gpx-card',
  '.page-header',
  '.status-banner',
  '.gpx-filter-bar',
  '.workspace-main section > .panel',
  '.workspace-main section > .split-workbench > .panel',
  '.workspace-main section > .split-workbench > div > .panel',
  '.workspace-main section > div > .panel',
].join(', ');

/**
 * Coordinates expressive, GPU-smooth scroll animations across Desktop, Tablet, and Mobile:
 * 1. Continuous topographic contour parallax (vertical drift + subtle lateral sway + gentle scale).
 * 2. Top scroll progress bar + sticky header elevation state (`.is-scrolled`).
 * 3. Staggered, directional scroll-reveal transitions + GPX SVG track self-drawing,
 *    safe under React 18 StrictMode double-effects and fast fling scrolling.
 */
export function useScrollMotion(activeView: AppViewId) {
  const contourRef = useRef<HTMLDivElement>(null);
  const progressRef = useRef<HTMLDivElement>(null);

  // 1. Continuous Scroll Scrubbing: Contour Parallax, Progress Bar & Sticky Header State
  useEffect(() => {
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    let rafId = 0;

    const updateOnScroll = () => {
      rafId = 0;
      const scrollY = window.scrollY || window.pageYOffset || 0;
      const doc = document.documentElement;
      const maxScroll = Math.max(1, doc.scrollHeight - window.innerHeight);
      const ratio = Math.max(0, Math.min(1, scrollY / maxScroll));

      if (progressRef.current) {
        progressRef.current.style.transform = `scaleX(${ratio.toFixed(4)})`;
      }

      const header = document.querySelector('.site-header');
      if (header) {
        header.classList.toggle('is-scrolled', scrollY > 14);
      }

      if (!reduced && contourRef.current) {
        const shiftY = -((scrollY * 0.36) % 640);
        const swayX = Math.sin(scrollY * 0.0032) * 24;
        const scale = 1 + Math.min(0.06, ratio * 0.06);
        contourRef.current.style.transform = `translate3d(${swayX.toFixed(
          1
        )}px, ${shiftY.toFixed(1)}px, 0) scale(${scale.toFixed(4)})`;
      }

      // Safety sweep on every scroll frame: ensure any visible target never stays hidden
      if (!reduced) {
        const vh = window.innerHeight || 800;
        const hiddenNodes = document.querySelectorAll<HTMLElement>(
          '.reveal-target:not(.is-visible)'
        );
        hiddenNodes.forEach((el) => {
          const rect = el.getBoundingClientRect();
          if (rect.top < vh * 0.94 && rect.bottom > 0) {
            el.classList.add('is-visible');
          }
        });
      }
    };

    const onScroll = () => {
      if (!rafId) {
        rafId = window.requestAnimationFrame(updateOnScroll);
      }
    };

    updateOnScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });

    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [activeView]);

  // 2. Bidirectional Scroll-Reveal & GPX Vector Draw-In Observer (StrictMode-safe)
  useEffect(() => {
    if (
      typeof window === 'undefined' ||
      typeof IntersectionObserver === 'undefined'
    ) {
      return;
    }

    const reduced = window.matchMedia?.(
      '(prefers-reduced-motion: reduce)'
    ).matches;
    if (reduced) return;

    const rootEl = document.getElementById('main-workspace');
    if (!rootEl) return;

    // Per-effect WeakSet ensures React StrictMode cleanup + remount always re-observes every element
    const observedSet = new WeakSet<HTMLElement>();

    const observer = new IntersectionObserver(
      (entries) => {
        const vh = window.innerHeight || 800;
        for (const entry of entries) {
          const el = entry.target as HTMLElement;
          if (entry.isIntersecting) {
            el.classList.add('is-visible');
          } else if (
            entry.boundingClientRect.top > vh + 80 &&
            !el.closest('.hero-split') &&
            !el.classList.contains('page-header')
          ) {
            el.classList.remove('is-visible');
          }
        }
      },
      {
        threshold: [0, 0.04],
        rootMargin: '0px 0px -16px 0px',
      }
    );

    let rafInitial1 = 0;
    let rafInitial2 = 0;

    const registerElements = (isInitialMount = false) => {
      const nodes = Array.from(
        rootEl.querySelectorAll<HTMLElement>(REVEAL_SELECTOR)
      );
      const vh = window.innerHeight || 800;
      const initialInView: HTMLElement[] = [];

      nodes.forEach((el, idx) => {
        if (observedSet.has(el)) return;
        observedSet.add(el);

        // Directional slide for 2-column Hero & Split Workbenches
        const parent = el.parentElement;
        if (
          parent &&
          (parent.classList.contains('hero-split') ||
            parent.classList.contains('split-workbench'))
        ) {
          const childIndex = Array.from(parent.children).indexOf(el);
          el.dataset.revealDir = childIndex === 0 ? 'left' : 'right';
        }

        // Stagger cards cleanly across columns
        if (
          el.classList.contains('gpx-card') ||
          el.classList.contains('tool-directory-row') ||
          el.classList.contains('faq-item')
        ) {
          el.style.transitionDelay = `${(idx % 3) * 85}ms`;
        } else {
          el.style.transitionDelay = '0ms';
        }

        el.classList.add('reveal-target');

        const rect = el.getBoundingClientRect();
        if (rect.top < vh * 0.96) {
          if (isInitialMount) {
            initialInView.push(el);
          } else {
            el.classList.add('is-visible');
          }
        }
        observer.observe(el);
      });

      if (initialInView.length > 0) {
        rafInitial1 = window.requestAnimationFrame(() => {
          rafInitial2 = window.requestAnimationFrame(() => {
            initialInView.forEach((el, i) => {
              el.style.transitionDelay = `${Math.min(i, 4) * 65}ms`;
              el.classList.add('is-visible');
            });
          });
        });
      }
    };

    registerElements(true);

    // Fallback safety timer in case an initial paint frame was throttled
    const safetyTimer = window.setTimeout(() => {
      const vh = window.innerHeight || 800;
      rootEl
        .querySelectorAll<HTMLElement>('.reveal-target:not(.is-visible)')
        .forEach((el) => {
          if (el.getBoundingClientRect().top < vh * 0.98) {
            el.classList.add('is-visible');
          }
        });
    }, 350);

    const mutation = new MutationObserver(() => {
      registerElements(false);
    });
    mutation.observe(rootEl, { childList: true, subtree: true });

    return () => {
      window.cancelAnimationFrame(rafInitial1);
      window.cancelAnimationFrame(rafInitial2);
      window.clearTimeout(safetyTimer);
      mutation.disconnect();
      observer.disconnect();
    };
  }, [activeView]);

  return { contourRef, progressRef };
}
