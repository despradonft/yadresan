import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  // a wish can carry a photo (≤1 MB) and a voice note (≤700 KB) in one action call
  experimental: { serverActions: { bodySizeLimit: "2mb" } },
  // Images from Supabase Storage come through our own domain (src/services/client.ts viaApp): one address to reach
  // for browsers and the phone app, and same-origin images the card studio can draw on a canvas.
  async rewrites() {
    const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
    return base ? [{ source: "/storage/:path*", destination: `${base}/storage/v1/:path*` }] : [];
  },
  images: {
    remotePatterns: [{ protocol: "https", hostname: "*.supabase.co" }],
  },
};

export default nextConfig;
