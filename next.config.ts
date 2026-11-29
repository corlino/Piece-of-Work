import path from "node:path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // The PDF route reads the resume font from disk (TAD 8).
  outputFileTracingIncludes: {
    "/api/resumes/[id]/pdf": ["./public/fonts/resume/**/*"],
  },
  turbopack: {
    // Pin the root: a stray ~/package-lock.json otherwise confuses root detection.
    root: path.resolve(__dirname),
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
