import { useId } from "react";
import { CITY_BY_ID, type CityId } from "../core/board";

interface SceneProps {
  accent: string;
}

function Pagoda({
  x,
  baseY,
  width,
  tiers,
  accent,
  roof = "#e1b77a",
}: {
  x: number;
  baseY: number;
  width: number;
  tiers: number;
  accent: string;
  roof?: string;
}) {
  const tierHeight = 12;
  const parts = [];
  for (let index = 0; index < tiers; index += 1) {
    const y = baseY - (index + 1) * tierHeight;
    const currentWidth = width * (1 - index / (tiers + 3));
    parts.push(
      <g key={index}>
        <rect
          x={x - currentWidth / 2}
          y={y}
          width={currentWidth}
          height={tierHeight}
          fill={index % 2 === 0 ? "#d8c09a" : accent}
          opacity={0.95}
        />
        <path
          d={`M ${x - currentWidth / 2 - 5} ${y + 1} L ${x} ${y - 7} L ${x + currentWidth / 2 + 5} ${y + 1} Z`}
          fill={roof}
        />
      </g>,
    );
  }
  parts.push(<rect key="spire" x={x - 1.5} y={baseY - tiers * tierHeight - 18} width={3} height={18} fill={roof} />);
  return <g>{parts}</g>;
}

function Hall({
  x,
  y,
  width,
  accent,
  roof = "#d6ab68",
}: {
  x: number;
  y: number;
  width: number;
  accent: string;
  roof?: string;
}) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect x={-width / 2} y={-18} width={width} height={18} fill={accent} />
      <rect x={-width / 2 + 5} y={-12} width={width - 10} height={12} fill="#2b1c18" opacity={0.6} />
      <path
        d={`M ${-width / 2 - 10} -18 L ${-width / 4} -32 L ${width / 4} -32 L ${width / 2 + 10} -18 Z`}
        fill={roof}
      />
      <rect x={-width / 4} y={-36} width={width / 2} height={5} fill={roof} />
      <rect x={-width / 2 - 12} y={0} width={width + 24} height={5} fill="#cfc4b2" opacity={0.7} />
    </g>
  );
}

function Bridge({ x, y, width, accent }: { x: number; y: number; width: number; accent: string }) {
  return (
    <g>
      <path
        d={`M ${x} ${y} Q ${x + width / 2} ${y - 42} ${x + width} ${y}`}
        fill="none"
        stroke={accent}
        strokeWidth={6}
      />
      <path
        d={`M ${x + 6} ${y - 2} Q ${x + width / 2} ${y - 52} ${x + width - 6} ${y - 2}`}
        fill="none"
        stroke="#d9b477"
        strokeWidth={2.5}
      />
      <path d={`M ${x - 8} ${y} L ${x + width + 8} ${y}`} stroke="#d9b477" strokeWidth={3} />
    </g>
  );
}

function Changan({ accent }: SceneProps) {
  return (
    <>
      <Pagoda x={160} baseY={150} width={50} tiers={7} accent={accent} />
      <g fill="#cbbfae" opacity={0.9}>
        <rect x={16} y={148} width={380} height={26} />
        {Array.from({ length: 15 }, (_, index) => (
          <rect key={index} x={20 + index * 25} y={140} width={14} height={8} />
        ))}
        <rect x={190} y={142} width={36} height={34} fill="#3a2118" />
        <path d="M 184 142 L 208 126 L 232 142 Z" fill={accent} />
      </g>
      <g fill="#2b1b15" opacity={0.78}>
        <ellipse cx={98} cy={174} rx={14} ry={6} />
        <path d="M 84 172 Q 88 158 94 166 Q 100 154 106 167 Q 112 160 114 172 Z" />
        <path d="M 96 172 L 92 184 M 102 172 L 104 184 M 97 164 L 92 156" stroke="#2b1b15" strokeWidth={2} />
      </g>
      <circle cx={332} cy={140} r={10} fill={accent} opacity={0.8} />
      <circle cx={350} cy={135} r={7} fill="#e1b77a" opacity={0.7} />
    </>
  );
}

function Luoyang({ accent }: SceneProps) {
  return (
    <>
      <Pagoda x={330} baseY={150} width={32} tiers={5} accent={accent} roof="#b98a54" />
      <path d="M 20 155 Q 56 94 100 116 Q 136 72 170 116 Q 208 86 244 120 L 244 170 L 20 170 Z" fill="#4b3933" />
      <path
        d="M 82 150 Q 82 102 120 102 Q 158 102 158 150 Z"
        fill="#201614"
      />
      <circle cx={120} cy={126} r={21} fill="#c79b65" opacity={0.85} />
      <circle cx={120} cy={120} r={7} fill="#f0cf9a" opacity={0.6} />
      <path d="M 100 149 Q 120 138 140 149" fill="none" stroke="#d6aa6a" strokeWidth={3} />
      {[82, 100, 196, 214, 232, 260, 282].map((x, index) => (
        <g key={x}>
          <circle cx={x} cy={170 - (index % 3) * 3} r={8} fill={index % 2 ? "#c04a5a" : "#df8a9c"} />
          <circle cx={x} cy={170 - (index % 3) * 3} r={3} fill="#f2d28d" opacity={0.8} />
        </g>
      ))}
    </>
  );
}

function Yanjing({ accent }: SceneProps) {
  return (
    <>
      <path
        d="M 0 132 L 52 88 L 94 112 L 132 62 L 200 100 L 246 64 L 300 100 L 356 58 L 420 108 L 420 170 L 0 170 Z"
        fill="#24363b"
      />
      <path
        d="M 0 86 L 45 60 L 84 80 L 132 34 L 190 70 L 238 36 L 282 64 L 320 40 L 376 72 L 420 50"
        fill="none"
        stroke="#cbbd9e"
        strokeWidth={4}
        opacity={0.75}
      />
      <g fill="#d2c7b4" opacity={0.9}>
        <rect x={22} y={148} width={376} height={26} />
        {Array.from({ length: 14 }, (_, index) => (
          <rect key={index} x={26 + index * 27} y={139} width={14} height={9} />
        ))}
      </g>
      <Hall x={210} y={148} width={104} accent={accent} />
      <Hall x={102} y={154} width={50} accent="#7d2b2e" roof="#c79e61" />
      <Hall x={318} y={154} width={50} accent="#7d2b2e" roof="#c79e61" />
      <circle cx={350} cy={42} r={24} fill="#e8be77" opacity={0.7} />
    </>
  );
}

function Bianliang({ accent }: SceneProps) {
  return (
    <>
      <rect x={0} y={132} width={420} height={80} fill="#1a3437" />
      <path d="M 0 132 Q 120 122 210 132 T 420 132" fill="none" stroke="#d8b171" strokeWidth={2} opacity={0.55} />
      <Bridge x={128} y={132} width={164} accent={accent} />
      <g>
        <Hall x={64} y={140} width={54} accent="#7e4a2e" roof="#d7aa68" />
        <Hall x={354} y={140} width={58} accent="#7e4a2e" roof="#d7aa68" />
      </g>
      <g fill="#34221c">
        <path d="M 198 174 L 238 166 L 252 172 L 212 182 Z" />
        <path d="M 230 163 L 234 143" stroke="#34221c" strokeWidth={2} />
        <path d="M 234 146 L 250 151 L 236 155 Z" fill="#d9b477" />
        <path d="M 298 164 L 334 157 L 348 163 L 310 172 Z" opacity={0.7} />
      </g>
      <g fill="#e0c08a" opacity={0.55}>
        <circle cx={80} cy={190} r={2} />
        <circle cx={112} cy={196} r={1.6} />
        <circle cx={330} cy={190} r={2} />
        <circle cx={300} cy={184} r={1.5} />
      </g>
    </>
  );
}

function Linan({ accent }: SceneProps) {
  return (
    <>
      <rect x={0} y={140} width={420} height={70} fill="#1d3b3e" />
      <path d="M 0 142 Q 120 130 220 142 T 420 142" fill="none" stroke="#c6d2c3" strokeWidth={2} opacity={0.45} />
      <Pagoda x={108} baseY={142} width={36} tiers={5} accent={accent} />
      <Bridge x={210} y={150} width={130} accent={accent} />
      <g>
        <circle cx={318} cy={172} r={11} fill="#5f7f56" />
        <circle cx={334} cy={180} r={8} fill="#6d9164" />
        <path d="M 319 176 L 319 186 M 332 182 L 332 192" stroke="#3f5a3d" strokeWidth={2} />
        <circle cx={320} cy={168} r={4} fill="#e6a2b0" />
        <circle cx={333} cy={177} r={3} fill="#e9bcc3" />
      </g>
      <g fill="#d6c9ae" opacity={0.8}>
        <rect x={244} y={162} width={34} height={10} rx={3} />
        <path d="M 252 161 L 264 146 L 276 161 Z" fill={accent} />
      </g>
      <circle cx={344} cy={52} r={22} fill="#e9c57f" opacity={0.72} />
    </>
  );
}

function Jinguan({ accent }: SceneProps) {
  return (
    <>
      <path d="M 0 148 L 58 92 L 114 128 L 176 76 L 246 126 L 306 90 L 366 126 L 420 96 L 420 180 L 0 180 Z" fill="#233a34" />
      <path d="M 0 92 L 48 58 L 92 84 L 148 44 L 204 78 L 254 50 L 312 82 L 364 52 L 420 80" fill="none" stroke="#859d86" strokeWidth={3} opacity={0.45} />
      <path d="M 0 166 Q 100 154 210 166 T 420 162 L 420 202 L 0 202 Z" fill="#1b3a38" />
      <g fill="#c5b28e" opacity={0.85}>
        <rect x={244} y={148} width={90} height={12} />
        <path d="M 264 148 L 264 124 M 280 148 L 280 118 M 296 148 L 296 120 M 312 148 L 312 124" stroke="#c5b28e" strokeWidth={4} />
        <circle cx={280} cy={118} r={8} fill="#c5b28e" />
      </g>
      <g stroke="#486b4b" strokeWidth={5} strokeLinecap="round">
        <path d="M 318 160 Q 314 110 322 66" />
        <path d="M 336 160 Q 338 108 332 58" opacity={0.8} />
        <path d="M 356 160 Q 360 116 350 72" opacity={0.6} />
      </g>
      <g fill="#527a52" opacity={0.8}>
        <path d="M 322 86 Q 300 74 296 90 Q 310 92 322 86 Z" />
        <path d="M 334 74 Q 354 60 360 78 Q 344 82 334 74 Z" />
      </g>
      <Hall x={82} y={170} width={58} accent="#7a4b2f" roof={accent} />
    </>
  );
}

function Dali({ accent }: SceneProps) {
  return (
    <>
      <path d="M 0 132 L 72 76 L 126 112 L 198 58 L 262 106 L 330 68 L 420 116 L 420 168 L 0 168 Z" fill="#2b3e50" />
      <path d="M 0 150 Q 100 138 200 150 T 420 146 L 420 198 L 0 198 Z" fill="#1c3540" />
      <g opacity={0.95}>
        <Pagoda x={150} baseY={150} width={26} tiers={8} accent="#d2c7b4" roof="#d8b171" />
        <Pagoda x={194} baseY={154} width={30} tiers={9} accent="#d2c7b4" roof="#d8b171" />
        <Pagoda x={238} baseY={150} width={26} tiers={8} accent="#d2c7b4" roof="#d8b171" />
      </g>
      <g opacity={0.32} fill="#d2c7b4">
        <rect x={130} y={172} width={110} height={22} rx={4} />
        <path d="M 148 172 L 152 190 M 194 172 L 194 190 M 236 172 L 232 190" stroke="#1c3540" strokeWidth={4} />
      </g>
      <g fill="#dfa6b0" opacity={0.8}>
        <circle cx={82} cy={180} r={4} />
        <circle cx={98} cy={188} r={3} />
        <circle cx={334} cy={184} r={4} />
      </g>
      <path d="M 40 160 Q 70 140 84 152 Q 98 132 120 150" fill="none" stroke={accent} strokeWidth={2} opacity={0.5} />
    </>
  );
}

function Luoxie({ accent }: SceneProps) {
  return (
    <>
      <path
        d="M 0 126 L 48 54 L 114 96 L 166 38 L 218 82 L 270 46 L 328 92 L 384 56 L 420 88 L 420 172 L 0 172 Z"
        fill="#33405a"
      />
      <path d="M 0 112 L 42 84 L 80 102 L 136 58 L 196 90 L 254 66 L 320 98 L 384 72 L 420 96" fill="none" stroke="#e6e0d2" strokeWidth={8} opacity={0.5} />
      <ellipse cx={210} cy={150} rx={150} ry={54} fill="#4a3b35" />
      <g>
        <rect x={146} y={92} width={130} height={52} fill="#d6c4a8" />
        <path d="M 146 104 L 276 104 L 276 144 L 146 144 Z" fill="#b04a3c" opacity={0.65} />
        <path d="M 170 92 L 170 70 L 214 70 L 214 92" fill={accent} />
        <path d="M 184 70 L 184 61 L 200 61 L 200 70" fill="#e0ba70" />
        <g fill="#2a1b17">
          <rect x={158} y={110} width={8} height={13} />
          <rect x={178} y={110} width={8} height={13} />
          <rect x={198} y={110} width={8} height={13} />
          <rect x={224} y={110} width={8} height={13} />
          <rect x={246} y={110} width={8} height={13} />
        </g>
        <path d="M 190 144 L 190 128 L 206 128 L 206 144" fill="#2a1b17" />
      </g>
      <path d="M 56 100 L 132 52" stroke="#4b3d32" strokeWidth={2} />
      {[0, 1, 2, 3, 4, 5].map((index) => {
        const x = 60 + index * 13;
        const y = 98 - index * 8;
        return (
          <path
            key={index}
            d={`M ${x} ${y} l 10 1 l -5 11 z`}
            fill={["#c04a4a", "#e5d58b", "#4f7b88", "#d28a4a", "#e5d58b", "#c04a4a"][index]}
            opacity={0.85}
          />
        );
      })}
      <circle cx={332} cy={48} r={21} fill="#e7d5a1" opacity={0.65} />
    </>
  );
}

function Scene({ cityId, accent }: { cityId: CityId; accent: string }) {
  switch (cityId) {
    case "changan":
      return <Changan accent={accent} />;
    case "luoyang":
      return <Luoyang accent={accent} />;
    case "yanjing":
      return <Yanjing accent={accent} />;
    case "bianliang":
      return <Bianliang accent={accent} />;
    case "linan":
      return <Linan accent={accent} />;
    case "jinguan":
      return <Jinguan accent={accent} />;
    case "dali":
      return <Dali accent={accent} />;
    case "luoxie":
      return <Luoxie accent={accent} />;
    default:
      return null;
  }
}

export function CityScene({
  cityId,
  className = "",
}: {
  cityId: CityId;
  className?: string;
}) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const city = CITY_BY_ID[cityId];
  return (
    <svg
      className={`dw-city-scene ${className}`}
      viewBox="0 0 420 210"
      preserveAspectRatio="xMidYMid slice"
      role="img"
      aria-label={`${city.name}城市风物`}
    >
      <defs>
        <linearGradient id={`${uid}-sky`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#17242f" />
          <stop offset="0.55" stopColor="#4c3a39" />
          <stop offset="1" stopColor="#8c5d42" />
        </linearGradient>
        <linearGradient id={`${uid}-mist`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#f1d6a2" stopOpacity="0" />
          <stop offset="1" stopColor="#f1d6a2" stopOpacity="0.18" />
        </linearGradient>
      </defs>
      <rect width="420" height="210" fill={`url(#${uid}-sky)`} />
      <circle cx="340" cy="48" r="28" fill="#e7c078" opacity="0.26" />
      <path d="M 0 122 L 52 84 L 94 108 L 142 68 L 204 106 L 256 74 L 312 108 L 364 76 L 420 104 L 420 172 L 0 172 Z" fill="#28343a" opacity="0.72" />
      <path d="M 0 136 L 70 104 L 122 126 L 186 96 L 246 128 L 310 102 L 372 128 L 420 110 L 420 180 L 0 180 Z" fill="#1c2a2d" opacity="0.82" />
      <Scene cityId={cityId} accent={city.color} />
      <rect y="142" width="420" height="68" fill={`url(#${uid}-mist)`} />
    </svg>
  );
}
