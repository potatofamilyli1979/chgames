import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
// @ts-expect-error type error without @types/node package
import process from "node:process";
// @ts-expect-error type error without @types/node package
import { rmSync } from "node:fs";
// @ts-expect-error type error without @types/node package
import { resolve } from "node:path";
const host = process.env.TAURI_DEV_HOST;

let buildOutDir = "dist";

/**
 * 原始美术源稿（public/art/incoming）不进入发布包；游戏运行时只读转换后的 WebP。
 * 开发服务器仍可访问这些文件，方便美术/开发对照。
 */
const excludeIncomingArt = {
  name: "exclude-incoming-art",
  apply: "build" as const,
  configResolved(config: { build: { outDir: string } }) {
    buildOutDir = config.build.outDir;
  },
  closeBundle() {
    rmSync(resolve(buildOutDir, "art/incoming"), { recursive: true, force: true });
  },
};

export default defineConfig(() => {
  const assetVersion = Date.now().toString(36);
  return {
    define: {
      __ASSET_VERSION__: JSON.stringify(assetVersion),
    },
    plugins: [react(), excludeIncomingArt],

    clearScreen: false,
    server: {
      // 斗地主用 1420，象棋用 1430，麻将以 1440；大富翁单独用 1450。
      port: 1450,
      strictPort: true,
      host: host || false,
      hmr: host
        ? {
            protocol: "ws",
            host,
            port: 1451,
          }
        : undefined,
      watch: {
        ignored: ["**/src-tauri/**"],
      },
    },
  };
});
