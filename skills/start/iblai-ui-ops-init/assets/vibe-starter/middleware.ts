import type { NextRequest } from 'next/server';
import { applyCsp } from '@iblai/iblai-js/security/next';

// NOTE: on Next.js 16+ this file convention is deprecated — rename it to
// `proxy.ts` and rename the exported function to `proxy`. The body is
// unchanged. See https://nextjs.org/docs/messages/middleware-to-proxy

// Files the agent shares open in the chat's canvas from a short-lived storage
// link: the canvas reads pdf, Word and Excel bytes from it (connect-src) and
// frames a pdf it could not draw itself (frame-src). The wildcard covers
// <bucket>.s3.amazonaws.com; add a regional bucket's host here.
const STORAGE_HOSTS = ['https://*.s3.amazonaws.com'];

// Server components don't have direct access to the request URL/pathname.
// Forward the pathname as a header so layouts can read it via `headers()` and
// branch on the current route.
export function middleware(request: NextRequest) {
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set('x-pathname', request.nextUrl.pathname);

  // Attach the per-request, nonce-based Content-Security-Policy. applyCsp
  // stamps the nonce onto these same request headers — preserving x-pathname —
  // and returns the response carrying the CSP header.
  //
  // `next dev` runs report-only so React Refresh / eval() and the error
  // overlay work (the SDK auto-allows dev eval in report-only mode); without
  // it every dev page load reports "eval() is not supported in this
  // environment". NODE_ENV is inlined per build command, so production builds
  // pass `undefined` and the SDK's own resolution stays authoritative:
  // enforce by default, overridable at runtime with CSP_MODE=report-only
  // (validated by the SDK — unknown values fall safe to report-only).
  return applyCsp(request, {
    requestHeaders,
    mode:
      process.env.NODE_ENV === 'development' ? 'report-only' : undefined,
    connectSrc: STORAGE_HOSTS,
    // blob: a pdf the canvas cannot draw is framed from its own bytes.
    frameSrc: ['blob:', ...STORAGE_HOSTS],
  });
}

export const config = {
  // api/html-preview stays out: its answer carries the policy that holds an
  // HTML file from the agent in, and this one would replace it. `next dev`
  // hides the mistake (report-only keeps both); a production build shows the
  // file's code instead of running it.
  matcher: ['/((?!_next/static|_next/image|favicon.ico|api/html-preview).*)'],
};
