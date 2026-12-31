/**
 * Subpath-safe URL helpers so the app works identically on:
 * - localhost dev (/)
 * - Vercel root domain (/)
 * - GitHub Pages project subpath (/the-seventh-bell/)
 */

export function assetUrl(path: string): string {
  const base = import.meta.env.BASE_URL || './';
  const cleanBase = base.endsWith('/') ? base : `${base}/`;
  const cleanPath = path.startsWith('/') ? path.slice(1) : path;
  return `${cleanBase}${cleanPath}`;
}

export type AppRoute = 'town' | 'battle' | 'viewer';

export function getCurrentRoute(): AppRoute {
  const hash = window.location.hash.replace(/^#/, '');
  if (hash.startsWith('/battle')) return 'battle';
  if (hash.startsWith('/viewer')) return 'viewer';
  if (hash === '/' || hash === '') {
    const pathname = window.location.pathname;
    if (pathname.endsWith('/battle') || pathname.includes('/battle/')) return 'battle';
    if (pathname.endsWith('/viewer') || pathname.includes('/viewer/')) return 'viewer';
  }
  return 'town';
}

export function routeHref(route: AppRoute): string {
  if (route === 'town') return '#/';
  return `#/${route}`;
}
