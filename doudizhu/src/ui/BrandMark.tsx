const ICON_BASE = import.meta.env.BASE_URL || "/";

/** 顶栏品牌徽章，使用与桌面应用图标相同的 PNG。 */
export function BrandMark() {
  return (
    <span className="brand-mark" aria-hidden="true">
      <img src={`${ICON_BASE}app-icon.png`} alt="" draggable={false} />
    </span>
  );
}
