/**
 * Session cookies are only read on the server, so they are httpOnly. Shared by
 * the server client and the proxy, which must agree on these options.
 */
export const SESSION_COOKIE_OPTIONS = {
  httpOnly: true,
  sameSite: "lax",
  secure: process.env.NODE_ENV === "production",
  path: "/",
  maxAge: 60 * 60 * 24 * 30, // 30 days since last refresh, as in preview mode
} as const;
