import { rankOf, suitOf } from "../core/cards";

// suitOf 的顺序与 src/core/cards.ts 一致：0=黑桃 1=红桃 2=梅花 3=方块。
const SUIT_FILE_NAMES = ["spades", "hearts", "clubs", "diamonds"] as const;
const RANK_FILE_NAMES = [
  "3",
  "4",
  "5",
  "6",
  "7",
  "8",
  "9",
  "10",
  "j",
  "q",
  "k",
  "a",
  "2",
] as const;

/**
 * 标准 54 张牌面的文件名。
 * 正面图案来自公开领域 / CC0 的 AustinGabriel 标准扑克牌项目，
 * 运行时使用由原始 SVG 导出的 320×448 WebP；来源和导出说明见 public/cards/CREDITS.md。
 */
export function cardFaceFile(card: number): string {
  if (card === 52) return "joker-small.webp";
  if (card === 53) return "joker-big.webp";
  return `${SUIT_FILE_NAMES[suitOf(card)]}-${RANK_FILE_NAMES[rankOf(card)]}.webp`;
}

// 牌面 URL 带版本参数，避免浏览器沿用旧的图片缓存（部署更新后可强制重新取图）。
const CARD_ASSET_VERSION = "2";

type CardFaceVariant = "auto" | "desktop" | "mobile";

/** 手机竖屏/横屏使用独立的大角标牌面；桌面和平板保持原标准牌面。 */
export function prefersMobileCardFace(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia(
      "(max-width: 760px), (orientation: landscape) and (max-height: 560px) and (max-width: 1000px)",
    ).matches
  );
}

export function cardFaceUrl(
  card: number,
  baseUrl: string = import.meta.env.BASE_URL || "/",
  variant: CardFaceVariant = "auto",
): string {
  const base = baseUrl.endsWith("/") ? baseUrl : `${baseUrl}/`;
  const mobile = variant === "mobile" || (variant === "auto" && prefersMobileCardFace());
  return `${base}cards/${mobile ? "mobile/" : ""}${cardFaceFile(card)}?v=${CARD_ASSET_VERSION}`;
}
