/**
 * Next.js 16 Proxy (`proxy.ts`):
 * Automatically redirects insecure HTTP requests to HTTPS in production deployments
 * behind reverse proxies (Vercel, Nginx, Cloudflare, Render, Railway) when
 * `x-forwarded-proto` is `http`. Localhost development is never broken.
 */
import { NextResponse, type NextRequest } from "next/server";

export function proxy(request: NextRequest) {
  const proto = request.headers.get("x-forwarded-proto");
  const host = request.headers.get("host") || "";
  const isLocal =
    host.startsWith("localhost") ||
    host.startsWith("127.0.0.1") ||
    host.startsWith("192.168.");

  if (proto === "http" && !isLocal) {
    const httpsUrl = new URL(request.url);
    httpsUrl.protocol = "https:";
    return NextResponse.redirect(httpsUrl, 308);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|images/).*)"],
};
