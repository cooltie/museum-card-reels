import type { NextConfig } from "next";
import path from "node:path";

const nextConfig: NextConfig = {
  output: "standalone",
  serverExternalPackages: ["@resvg/resvg-js", "sharp", "satori", "harfbuzzjs"],
  // Without this, Turbopack walks up looking for a lockfile to infer the
  // workspace root and finds an unrelated one at ~/package-lock.json
  // (outside this git repo), which it then refuses to use and warns about.
  turbopack: {
    root: path.join(__dirname),
  },
};

export default nextConfig;
