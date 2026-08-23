import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // output: "standalone",
  transpilePackages: ["@picket/shared", "@picket/db"],
};

export default nextConfig;
