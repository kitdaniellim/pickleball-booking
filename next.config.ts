import type { NextConfig } from "next";

/**
 * GitHub Pages build: a static export. The Pages workflow sets GITHUB_PAGES=true and passes the address it
 * will publish to (PAGES_BASE_PATH such as "/pickleball-booking", PAGES_ORIGIN such as "https://user.github.io"),
 * so nothing about the address lives in the code. `next dev` and `next start` keep working at "/".
 */
const pages = process.env.GITHUB_PAGES === "true";
const basePath = pages ? (process.env.PAGES_BASE_PATH ?? "") : "";

const nextConfig: NextConfig = {
  ...(pages ? { output: "export" as const, trailingSlash: true } : {}),
  basePath,
  env: {
    NEXT_PUBLIC_BASE_PATH: basePath,
    NEXT_PUBLIC_SITE_URL: pages ? (process.env.PAGES_ORIGIN ?? "") : "",
  },
};

export default nextConfig;
