import type { NextConfig } from "next";

/*
 * Cache Components is intentionally off: Takda's availability and booking
 * data must always be live, and the stricter caching rules add friction.
 * The Tailwind loader must be registered here or no utility class is generated.
 */
const nextConfig: NextConfig = {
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
