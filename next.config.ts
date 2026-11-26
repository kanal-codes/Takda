import type { NextConfig } from "next";

// Cache Components is intentionally off: Takda's availability and booking
// data must always be live, and the stricter caching rules add friction.
const nextConfig: NextConfig = {};

export default nextConfig;
