import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Self-contained server build for the Docker image (see Dockerfile / DEPLOY.md)
  output: "standalone",
};

export default nextConfig;
