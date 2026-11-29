import type { NextConfig } from "next";
import { copyFileSync, mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
// MapLibre 6 uses a module worker plus a shared module. Serve the matching
// installed version locally; a bundled import.meta.url is not a worker URL.
const mapRoot = join(process.cwd(), "node_modules", "maplibre-gl");
const mapVersion = JSON.parse(
  readFileSync(join(mapRoot, "package.json"), "utf8"),
).version;
const mapAssets = join(
  process.cwd(),
  "public",
  "vendor",
  "maplibre",
  mapVersion,
);
mkdirSync(mapAssets, { recursive: true });
for (const file of ["maplibre-gl-worker.mjs", "maplibre-gl-shared.mjs"]) {
  copyFileSync(join(mapRoot, "dist", file), join(mapAssets, file));
}
copyFileSync(join(mapRoot, "LICENSE.txt"), join(mapAssets, "LICENSE.txt"));
const config: NextConfig = {
  distDir: process.env.TRAVEL_LOCAL_CHATGPT === "1" ? ".next/local" : ".next",
  logging: { incomingRequests: { ignore: [/\/auth\/callback/] } },
};
export default config;
