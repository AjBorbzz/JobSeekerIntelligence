import type { NextConfig } from "next";

const api = (process.env.FASTAPI_URL ?? "http://127.0.0.1:8000").replace(/\/+$/, "");

const config: NextConfig = {
  agentRules: false,
  devIndicators: false,
  experimental: { proxyTimeout: 300_000 },
  async rewrites() {
    return ["/jobs/:path*", "/resumes/:path*", "/health", "/docs", "/openapi.json", "/ollama/test"]
      .map((source) => ({ source, destination: `${api}${source}` }));
  },
};

export default config;
