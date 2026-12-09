import type { NextConfig } from "next";

/**
 * Security headers applied to every route:
 * - Strict-Transport-Security (HSTS): tells browsers to always connect via HTTPS
 * - X-Content-Type-Options: prevents MIME-type sniffing
 * - X-Frame-Options: blocks clickjacking in external iframes
 * - Referrer-Policy: limits referrer data sent to third-party origins
 * - Permissions-Policy: disables unused browser sensors (camera/mic/geolocation)
 */
const securityHeaders = [
  {
    key: "Strict-Transport-Security",
    value: "max-age=63072000; includeSubDomains; preload",
  },
  {
    key: "X-Content-Type-Options",
    value: "nosniff",
  },
  {
    key: "X-Frame-Options",
    value: "SAMEORIGIN",
  },
  {
    key: "Referrer-Policy",
    value: "strict-origin-when-cross-origin",
  },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=()",
  },
];

const nextConfig: NextConfig = {
  devIndicators: false,
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: securityHeaders,
      },
    ];
  },
};

export default nextConfig;
