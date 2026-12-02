/**
 * Minimaler URL-Fragment-Router für die zwei Einstiege der Anwendung.
 *
 * Die App hat bewusst kein Router-Framework: sie ist eine statische
 * Single-Page-Anwendung (GitHub Pages, kein Server-Routing). Der bisherige
 * Start lief ausschließlich über den Zustand-Store; für die neue Landingpage
 * brauchen wir aber eine echte, aufrufbare URL, die nach Auswahl/Reload
 * stabil bleibt und einen direkten Sandbox-Aufruf nicht kaputtmacht.
 *
 * Routen:
 *   (kein Fragment / unbekannt)  → Landingpage
 *   #/vorlagen                  → Landingpage (explizit, z. B. für Links)
 *   #/sandbox                   → bestehende Sandbox
 *
 * Bewusst Hash-basiert: funktioniert ohne Server-Rewrite auf Projekt-Seiten
 * und kollidiert nicht mit dem in der Architektur vorgesehenen URL-Fragment
 * für geteilte Projektzustände (`docs/engineering/system-architecture.md` §L5).
 */
import { useCallback, useEffect, useState } from 'react';

export type AppRoute = 'landing' | 'sandbox';

export const LANDING_HASH = '#/vorlagen';
export const SANDBOX_HASH = '#/sandbox';

/** Rein lesend — ohne `window` (SSR/Tests) immer Landing. */
export function parseRoute(hash: string): AppRoute {
  const clean = hash.trim().toLowerCase();
  if (clean === SANDBOX_HASH || clean === '#/sandbox/' || clean === '#sandbox') return 'sandbox';
  return 'landing';
}

export function currentRoute(): AppRoute {
  if (typeof window === 'undefined') return 'landing';
  return parseRoute(window.location.hash);
}

export function routeUrl(route: AppRoute): string {
  return route === 'sandbox' ? SANDBOX_HASH : LANDING_HASH;
}

/**
 * Setzt die Route per `history.pushState` — ohne das Browser-`hashchange`
 * doppelt auszulösen. `replaceState` für Redirects (z. B. ungültige IDs),
 * damit der Zurück-Knopf nicht in einer Sackgasse landet.
 */
export function navigate(route: AppRoute, opts?: { replace?: boolean }): void {
  if (typeof window === 'undefined') return;
  const url = routeUrl(route);
  const current = `${window.location.pathname}${window.location.search}${window.location.hash}`;
  const target = `${window.location.pathname}${window.location.search}${url}`;
  if (current === target) return;
  if (opts?.replace) window.history.replaceState(null, '', target);
  else window.history.pushState(null, '', target);
  // pushState feuert kein hashchange — Subscriber manuell informieren.
  window.dispatchEvent(new PopStateEvent('popstate'));
}

/** Reaktiver Routen-Hook: reagiert auf Zurück/Vorwärts und navigate(). */
export function useRoute(): AppRoute {
  const [route, setRoute] = useState<AppRoute>(() => currentRoute());
  useEffect(() => {
    const on = (): void => setRoute(currentRoute());
    window.addEventListener('popstate', on);
    window.addEventListener('hashchange', on);
    return () => {
      window.removeEventListener('popstate', on);
      window.removeEventListener('hashchange', on);
    };
  }, []);
  return route;
}

/** Rein funktionaler Helfer für Tests: bekannte Sandbox-Ziele. */
export function isSandboxRoute(hash: string): boolean {
  return parseRoute(hash) === 'sandbox';
}

export function useLandingNavigation(): {
  readonly goToSandbox: () => void;
  readonly goToLanding: () => void;
} {
  const goToSandbox = useCallback(() => navigate('sandbox'), []);
  const goToLanding = useCallback(() => navigate('landing'), []);
  return { goToSandbox, goToLanding };
}