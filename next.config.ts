import type { NextConfig } from "next";

/**
 * GitHub Pages build: a static export served from https://<user>.github.io/pickleball-booking/.
 * Only the Pages workflow sets GITHUB_PAGES=true, so `next dev` / `next start` keep working at "/".
 */
const pages = process.env.GITHUB_PAGES === "true";
const basePath = pages ? "/pickleball-booking" : "";

const nextConfig: NextConfig = {
  ...(pages ? { output: "export" as const, trailingSlash: true } : {}),
  basePath,
  env: { NEXT_PUBLIC_BASE_PATH: basePath },
};

export default nextConfig;
