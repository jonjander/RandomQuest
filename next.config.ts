import type { NextConfig } from "next";

const pages = process.env.GITHUB_PAGES === "1";

const nextConfig: NextConfig = {
  output: "export",
  trailingSlash: true,
  images: { unoptimized: true },
  ...(pages ? { basePath: "/RandomQuest", assetPrefix: "/RandomQuest" } : {}),
};

export default nextConfig;
