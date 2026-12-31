const ASSET_BASE = import.meta.env.BASE_URL || "/";
// 网页部署在 /dafuweng/ 且 Nginx 会对图片缓存 7 天：给 public 资源加构建版本参数，
// 避免旧访客继续命中同名的旧精灵/建筑/头像。桌面版（base=/）与开发模式保持原路径。
const WEB_ASSET_VERSION =
  ASSET_BASE === "/dafuweng/" && typeof __ASSET_VERSION__ === "string"
    ? __ASSET_VERSION__
    : "";

/** 将 public/ 下的资源路径转换成同时适配网页部署与 Tauri 根路径的 URL。 */
export function assetUrl(path: string): string {
  const base = ASSET_BASE.endsWith("/") ? ASSET_BASE : `${ASSET_BASE}/`;
  const url = `${base}${path.replace(/^\/+/, "")}`;
  if (!WEB_ASSET_VERSION) return url;
  return `${url}${url.includes("?") ? "&" : "?"}v=${WEB_ASSET_VERSION}`;
}
