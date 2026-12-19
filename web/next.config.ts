import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Pages read the session cookie and the database on every request, so they
  // stay fully dynamic; cacheComponents is left off on purpose.
  serverExternalPackages: ["viem", "@libsql/client"],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
