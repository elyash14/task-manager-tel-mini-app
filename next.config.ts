import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Smaller Docker / Coolify images — trace includes server deps such as `@prisma/client`
  output: "standalone",
};

export default nextConfig;
