import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Section addresses people type or shorten links to; they have no page of their own.
  async redirects() {
    return [
      { source: "/settings", destination: "/settings/brokerage", permanent: false },
      { source: "/portfolio", destination: "/portfolio/add", permanent: false },
      { source: "/home", destination: "/dashboard", permanent: false },
      { source: "/app", destination: "/dashboard", permanent: false },
      { source: "/admin/shared", destination: "/shared", permanent: false },
    ];
  },
  experimental: {
    serverActions: {
      bodySizeLimit: "2mb",
    },
  },
};

export default nextConfig;
