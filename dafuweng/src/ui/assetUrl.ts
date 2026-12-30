const ASSET_BASE = import.meta.env.BASE_URL || "/";

/** 将 public/ 下的资源路径转换成同时适配网页部署与 Tauri 根路径的 URL。 */
export function assetUrl(path: string): string {
  const base = ASSET_BASE.endsWith("/") ? ASSET_BASE : `${ASSET_BASE}/`;
  return `${base}${path.replace(/^\/+/, "")}`;
}
