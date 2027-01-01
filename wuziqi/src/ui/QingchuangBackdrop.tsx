/** 晴窗闲弈背景：暖色窗光、竹影与木格窗，纯 SVG + CSS，不依赖外网字体/图片。 */
export function QingchuangBackdrop() {
  return (
    <div className="wuziqi-backdrop" aria-hidden="true">
      <svg viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice">
        <defs>
          <linearGradient id="wuziqi-sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#1e160e" />
            <stop offset="56%" stopColor="#120e09" />
            <stop offset="100%" stopColor="#0b0805" />
          </linearGradient>
          <radialGradient id="wuziqi-sun-glow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="rgba(248, 214, 150, 0.34)" />
            <stop offset="48%" stopColor="rgba(248, 214, 150, 0.12)" />
            <stop offset="100%" stopColor="rgba(248, 214, 150, 0)" />
          </radialGradient>
          <linearGradient id="wuziqi-window-glass" x1="0" y1="0" x2="0.6" y2="1">
            <stop offset="0%" stopColor="rgba(250, 224, 166, 0.46)" />
            <stop offset="58%" stopColor="rgba(206, 142, 76, 0.26)" />
            <stop offset="100%" stopColor="rgba(120, 70, 32, 0.14)" />
          </linearGradient>
          <linearGradient id="wuziqi-beam" x1="1" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="rgba(248, 218, 162, 0.16)" />
            <stop offset="100%" stopColor="rgba(248, 218, 162, 0)" />
          </linearGradient>
          <linearGradient id="wuziqi-bamboo" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="rgba(44, 68, 48, 0.82)" />
            <stop offset="100%" stopColor="rgba(19, 32, 22, 0.5)" />
          </linearGradient>
        </defs>

        <rect width="1440" height="900" fill="url(#wuziqi-sky)" />
        <circle cx="560" cy="270" r="430" fill="url(#wuziqi-sun-glow)" />

        {/* 右上木格窗：即使大部分被面板遮挡，窗光仍从边缘透出。 */}
        <g>
          <rect x="948" y="34" width="492" height="620" rx="10" fill="url(#wuziqi-window-glass)" />
          <rect
            x="948"
            y="34"
            width="492"
            height="620"
            rx="10"
            fill="none"
            stroke="rgba(46, 29, 15, 0.94)"
            strokeWidth="18"
          />
          <g stroke="rgba(48, 31, 16, 0.82)" strokeWidth="7" strokeLinecap="round">
            <line x1="1112" y1="48" x2="1112" y2="640" />
            <line x1="1276" y1="48" x2="1276" y2="640" />
            <line x1="962" y1="190" x2="1426" y2="190" />
            <line x1="962" y1="346" x2="1426" y2="346" />
            <line x1="962" y1="502" x2="1426" y2="502" />
          </g>
          <g stroke="rgba(48, 31, 16, 0.54)" strokeWidth="4">
            <line x1="966" y1="40" x2="1212" y2="650" />
            <line x1="1212" y1="40" x2="966" y2="650" />
          </g>
          <rect
            x="948"
            y="34"
            width="492"
            height="620"
            rx="10"
            fill="none"
            stroke="rgba(250, 216, 150, 0.28)"
            strokeWidth="2"
          />
        </g>

        {/* 从窗口斜落到棋盘的暖色光束。 */}
        <g>
          <polygon points="948,60 1440,60 640,900 0,900" fill="url(#wuziqi-beam)" opacity="0.8" />
          <polygon points="948,300 1440,300 900,900 260,900" fill="url(#wuziqi-beam)" opacity="0.55" />
          <polygon points="948,560 1440,560 1200,900 640,900" fill="url(#wuziqi-beam)" opacity="0.4" />
        </g>

        {/* 左侧与中右的竹枝竹叶，暗色剪影。 */}
        <g fill="none" stroke="url(#wuziqi-bamboo)" strokeLinecap="round">
          <path d="M-20 930 C80 720 60 520 130 300 C160 200 150 100 140 20" strokeWidth="15" />
          <path d="M170 930 C230 760 210 610 260 450 C285 365 275 290 280 210" strokeWidth="10" />
          <path d="M840 930 C790 760 820 600 760 430 C735 360 750 280 760 200" strokeWidth="11" />
        </g>
        <g fill="rgba(27, 46, 32, 0.78)">
          <ellipse cx="185" cy="360" rx="78" ry="17" transform="rotate(-32 185 360)" />
          <ellipse cx="240" cy="300" rx="64" ry="15" transform="rotate(18 240 300)" />
          <ellipse cx="120" cy="470" rx="74" ry="16" transform="rotate(26 120 470)" />
          <ellipse cx="300" cy="480" rx="58" ry="14" transform="rotate(-16 300 480)" />
          <ellipse cx="205" cy="640" rx="70" ry="16" transform="rotate(-28 205 640)" />
          <ellipse cx="780" cy="380" rx="72" ry="16" transform="rotate(28 780 380)" />
          <ellipse cx="735" cy="300" rx="64" ry="15" transform="rotate(-18 735 300)" />
          <ellipse cx="850" cy="500" rx="78" ry="17" transform="rotate(-26 850 500)" />
          <ellipse cx="700" cy="540" rx="56" ry="14" transform="rotate(16 700 540)" />
          <ellipse cx="815" cy="650" rx="68" ry="16" transform="rotate(24 815 650)" />
          <ellipse cx="1120" cy="780" rx="82" ry="15" transform="rotate(-18 1120 780)" />
          <ellipse cx="1240" cy="730" rx="70" ry="14" transform="rotate(12 1240 730)" />
        </g>
        <g fill="none" stroke="rgba(146, 176, 134, 0.3)" strokeWidth="2" strokeLinecap="round">
          <path d="M150 300 L120 270 M170 280 L150 250 M260 420 L290 395 M280 400 L310 380" />
          <path d="M780 400 L750 370 M800 380 L780 350 M760 520 L730 495" />
        </g>

        {/* 光尘。 */}
        <g fill="rgba(252, 226, 170, 0.5)">
          <circle cx="520" cy="220" r="2.4" />
          <circle cx="640" cy="340" r="1.8" />
          <circle cx="430" cy="410" r="1.6" />
          <circle cx="820" cy="230" r="2" />
          <circle cx="700" cy="480" r="1.8" />
          <circle cx="360" cy="250" r="1.4" />
          <circle cx="930" cy="430" r="1.6" />
          <circle cx="560" cy="600" r="1.5" />
        </g>
      </svg>
    </div>
  );
}
