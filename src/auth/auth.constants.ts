import type { CookieOptions } from 'express';

export const REFRESH_COOKIE = 'verifie_refresh_token';
export const REFRESH_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export const REUSE_GRACE_MS = 10_000;

export function refreshCookieOptions(): CookieOptions {
  const isProd = process.env.NODE_ENV === 'production';
  return {
    httpOnly: true,
    secure: isProd,
    sameSite: isProd ? 'none' : 'lax',
    path: '/auth',
  };
}