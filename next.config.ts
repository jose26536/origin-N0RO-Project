import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async redirects() {
    return [{ source: "/leads", destination: "/data/leads", permanent: false }];
  },
};

export default nextConfig;
