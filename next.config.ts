import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async redirects() {
    return [
      { source: "/leads", destination: "/data/leads", permanent: false },
      // Marketplace was removed from the product; old links land on the workspace home.
      { source: "/data/marketplace", destination: "/data", permanent: false },
      { source: "/data/marketplace/:path*", destination: "/data", permanent: false },
    ];
  },
};

export default nextConfig;
