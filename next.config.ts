import type { NextConfig } from "next";
import { BASE_PATH } from "./lib/rutas";

const nextConfig: NextConfig = {
  // Publicada bajo /checadas detrás del proxy (SPEC 06). Se incrusta al construir.
  basePath: BASE_PATH,
  // Servidor mínimo en .next/standalone para la imagen Docker (SPEC 06).
  output: "standalone",
  cacheComponents: true,
  partialPrefetching: true,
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
