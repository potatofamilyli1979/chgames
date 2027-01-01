/** 当前页面是否运行在 Tauri 桌面端（Linux 下为 tauri://，Windows 下为 tauri.localhost）。 */
export function isTauriRuntime(): boolean {
  if (typeof window === "undefined") return false;
  return (
    "__TAURI_INTERNALS__" in window ||
    "__TAURI__" in window ||
    window.location.protocol === "tauri:" ||
    window.location.hostname === "tauri.localhost"
  );
}
