import { cardFaceUrl } from "./ui/cardAssets";
import { CHARACTER_AVATAR_URLS } from "./ui/characterAvatars";

export interface AssetLoadProgress {
  done: number;
  total: number;
  group: string;
}

export interface AssetGroup {
  id: string;
  label: string;
  urls: readonly string[];
}

const ASSET_BASE = import.meta.env.BASE_URL || "/";

function assetUrl(path: string): string {
  const base = ASSET_BASE.endsWith("/") ? ASSET_BASE : `${ASSET_BASE}/`;
  return `${base}${path.replace(/^\/+/, "")}`;
}

/**
 * 启动时等待的图片资源。
 *
 * 牌面（54 张）、头像和图标都是牌局开始前会立即出现的内容。
 * 音频（BGM、音效、固定语音）体积较大，仍在首次使用时加载，避免把进入牌局的时间
 * 拖到十几秒；牌面已经优化为 WebP，所有图片加起来远小于音频。
 */
export const ASSET_GROUPS: readonly AssetGroup[] = [
  {
    id: "brand",
    label: "应用图标",
    urls: [assetUrl("app-icon.png")],
  },
  {
    id: "cards",
    label: "牌面",
    urls: Array.from({ length: 54 }, (_, card) => cardFaceUrl(card)),
  },
  {
    id: "interface",
    label: "界面图标",
    urls: [
      assetUrl("avatars/landlord.png"),
      assetUrl("avatars/farmer.png"),
      assetUrl("favicon.png"),
      assetUrl("apple-touch-icon.png"),
    ],
  },
  {
    id: "characters",
    label: "角色头像",
    urls: CHARACTER_AVATAR_URLS,
  },
];

export const ASSET_TOTAL = ASSET_GROUPS.reduce((total, group) => total + group.urls.length, 0);

// 保留解码后的 Image 对象，避免浏览器过早回收刚预加载的图片。
const retainedImages: HTMLImageElement[] = [];

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.decoding = "async";
    image.onload = () => {
      const done = () => resolve(image);
      if (typeof image.decode === "function") {
        // 某些浏览器对 SVG 的 decode 支持有差异，解码失败不应阻止已经加载成功的图片。
        image.decode().then(done, done);
      } else {
        done();
      }
    };
    image.onerror = () => reject(new Error(`图片加载失败：${url}`));
    image.src = url;
  });
}

/**
 * 预加载所有启动图片。进度按整批图片计算，并在每张图片完成（含解码）后更新。
 */
export async function preloadGameAssets(
  onProgress: (progress: AssetLoadProgress) => void,
): Promise<void> {
  retainedImages.length = 0;
  let done = 0;
  onProgress({ done, total: ASSET_TOTAL, group: "准备牌局" });

  for (const group of ASSET_GROUPS) {
    onProgress({ done, total: ASSET_TOTAL, group: group.label });
    const results = await Promise.allSettled(
      group.urls.map(async (url) => {
        const image = await loadImage(url);
        retainedImages.push(image);
        done++;
        onProgress({ done, total: ASSET_TOTAL, group: group.label });
      }),
    );
    const failed = results.find((result) => result.status === "rejected");
    if (failed && failed.status === "rejected") {
      throw failed.reason instanceof Error ? failed.reason : new Error("资源加载失败");
    }
  }
}
