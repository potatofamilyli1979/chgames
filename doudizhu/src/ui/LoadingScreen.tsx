import type { AssetLoadProgress } from "../preloadAssets";

interface LoadingScreenProps {
  progress: AssetLoadProgress;
  error: string | null;
  onRetry: () => void;
}

const ICON_BASE = import.meta.env.BASE_URL || "/";

export function LoadingScreen({ progress, error, onRetry }: LoadingScreenProps) {
  const total = Math.max(1, progress.total);
  const percent = Math.min(100, Math.round((progress.done / total) * 100));

  return (
    <div className="loading-overlay" role="status" aria-live="polite" aria-busy={!error}>
      <div className="loading-panel">
        <div className="loading-logo-wrap">
          <span className="loading-logo-fallback" aria-hidden="true">
            斗
          </span>
          <img
            className="loading-logo"
            src={`${ICON_BASE}app-icon.png`}
            alt=""
            draggable={false}
          />
        </div>
        <div className="loading-eyebrow">单机版 · 三人标准局</div>
        <h1>斗地主</h1>
        {error ? (
          <>
            <p className="loading-error">{error}</p>
            <p className="loading-tip">请检查网络后重试，已加载的资源会继续使用缓存。</p>
            <button type="button" className="btn btn--primary" onClick={onRetry}>
              重新加载
            </button>
          </>
        ) : (
          <>
            <div
              className="loading-bar"
              role="progressbar"
              aria-label="牌局资源加载进度"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={percent}
            >
              <span style={{ width: `${percent}%` }} />
            </div>
            <div className="loading-meta">
              <span>正在加载{progress.group}</span>
              <strong>{percent}%</strong>
            </div>
            <p className="loading-tip">
              首次加载会准备 54 张牌面、15 张角色头像和界面图片，完成后进入牌局。
            </p>
          </>
        )}
      </div>
    </div>
  );
}
