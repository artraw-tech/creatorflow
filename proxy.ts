import { NextResponse, type NextRequest } from "next/server";
import { jwtVerify } from "jose";

const SESSION_COOKIE = "cf_session";

/**
 * Edge middleware: fast gate for every /admin route. It verifies the signed
 * JWT (not just cookie presence). Admin layouts and API routes re-check the
 * session server-side as defense in depth.
 *
 * Note: if you deploy behind Cloudflare Pages with next-on-pages, keep this
 * file free of Node-only imports (only jose + Web Crypto are used here).
 */
export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const isLogin = pathname === "/admin/login";
  const token = request.cookies.get(SESSION_COOKIE)?.value;
  let valid = false;

  if (token) {
    try {
      const secret = process.env.AUTH_SECRET;
      if (secret && secret.length >= 32) {
        const { payload } = await jwtVerify(token, new TextEncoder().encode(secret), {
          issuer: "creatorflow",
          audience: "creatorflow-admin",
          algorithms: ["HS256"],
        });
        valid = Boolean(payload.sub);
      }
    } catch {
      valid = false;
    }
  }

  if (!valid && !isLogin) {
    const url = request.nextUrl.clone();
    url.pathname = "/admin/login";
    url.search = `?next=${encodeURIComponent(pathname + search)}`;
    const res = NextResponse.redirect(url);
    if (token) res.cookies.delete(SESSION_COOKIE);
    return res;
  }

  if (valid && isLogin) {
    const url = request.nextUrl.clone();
    url.pathname = "/admin";
    url.search = "";
    return NextResponse.redirect(url);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/admin/:path*"],
};
