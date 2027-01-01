/** 松间水墨背景：远山、松枝与淡月，纯 SVG + CSS，不依赖外网字体/图片。 */
export function InkBackdrop() {
  return (
    <div className="weiqi-backdrop" aria-hidden="true">
      <svg viewBox="0 0 1440 900" preserveAspectRatio="xMidYMax slice">
        <defs>
          <linearGradient id="weiqi-sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#14241d" />
            <stop offset="58%" stopColor="#0c1712" />
            <stop offset="100%" stopColor="#0a110d" />
          </linearGradient>
          <radialGradient id="weiqi-moon" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="rgba(246, 233, 196, 0.28)" />
            <stop offset="58%" stopColor="rgba(246, 233, 196, 0.08)" />
            <stop offset="100%" stopColor="rgba(246, 233, 196, 0)" />
          </radialGradient>
          <linearGradient id="weiqi-mountain-far" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="rgba(92, 122, 101, 0.32)" />
            <stop offset="100%" stopColor="rgba(20, 34, 27, 0)" />
          </linearGradient>
          <linearGradient id="weiqi-mountain-near" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="rgba(43, 67, 52, 0.55)" />
            <stop offset="100%" stopColor="rgba(8, 16, 12, 0)" />
          </linearGradient>
        </defs>
        <rect width="1440" height="900" fill="url(#weiqi-sky)" />
        <circle cx="1120" cy="200" r="240" fill="url(#weiqi-moon)" />

        <path
          d="M0 650 C120 560 190 610 280 520 C350 450 400 520 470 470 C540 420 600 500 670 560 C760 640 840 590 940 520 C1040 450 1130 560 1230 600 C1320 635 1390 610 1440 570 L1440 900 L0 900 Z"
          fill="url(#weiqi-mountain-far)"
        />
        <path
          d="M0 760 C150 700 240 760 360 690 C460 630 520 700 620 660 C720 620 800 700 900 730 C1020 765 1120 690 1240 720 C1340 745 1400 760 1440 740 L1440 900 L0 900 Z"
          fill="url(#weiqi-mountain-near)"
        />

        {/* 松枝：从右侧画外伸入，墨色低透明度 */}
        <g fill="none" stroke="rgba(34, 57, 43, 0.7)" strokeLinecap="round">
          <path d="M1460 330 C1310 310 1180 360 1040 300" strokeWidth="15" />
          <path d="M1220 336 C1170 390 1110 410 1040 410" strokeWidth="8" />
          <path d="M1130 350 C1080 280 1010 250 930 245" strokeWidth="7" />
          <path d="M1030 305 C1000 340 950 350 900 345" strokeWidth="5" />
        </g>
        <g fill="rgba(26, 47, 35, 0.68)">
          <ellipse cx="1008" cy="292" rx="70" ry="19" transform="rotate(-22 1008 292)" />
          <ellipse cx="1128" cy="268" rx="78" ry="20" transform="rotate(-12 1128 268)" />
          <ellipse cx="1232" cy="316" rx="84" ry="22" transform="rotate(6 1232 316)" />
          <ellipse cx="1340" cy="330" rx="92" ry="24" transform="rotate(-4 1340 330)" />
          <ellipse cx="962" cy="346" rx="52" ry="15" transform="rotate(-8 962 346)" />
          <ellipse cx="1062" cy="366" rx="46" ry="14" transform="rotate(10 1062 366)" />
        </g>
        <g fill="none" stroke="rgba(122, 157, 128, 0.34)" strokeWidth="2" strokeLinecap="round">
          <path d="M950 270 L930 252 M970 264 L956 244 M996 282 L978 268 M1150 246 L1136 228 M1176 252 L1166 232" />
          <path d="M1280 300 L1264 282 M1310 310 L1300 288 M1380 322 L1368 302" />
        </g>
      </svg>
    </div>
  );
}
