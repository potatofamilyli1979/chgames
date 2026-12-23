export type CourtKind = "prince" | "queen" | "king";

interface CourtArtProps {
  kind: CourtKind;
  suitSymbol: string;
}

/** J / Q / K 王后、国王、王子的牌面插画（原创 SVG）。 */
export function CourtArt({ kind, suitSymbol }: CourtArtProps) {
  return (
    <svg
      className={`court-art court-art--${kind}`}
      viewBox="0 0 72 96"
      aria-hidden="true"
      focusable="false"
    >
      <rect className="court-frame" x="4.5" y="4.5" width="63" height="87" rx="7" />
      <text className="court-watermark" x="36" y="73" textAnchor="middle">
        {suitSymbol}
      </text>

      {kind === "king" ? (
        <KingFigure suitSymbol={suitSymbol} />
      ) : kind === "queen" ? (
        <QueenFigure suitSymbol={suitSymbol} />
      ) : (
        <PrinceFigure suitSymbol={suitSymbol} />
      )}
    </svg>
  );
}

function KingFigure({ suitSymbol }: { suitSymbol: string }) {
  return (
    <g>
      <path className="court-robe" d="M10 92 Q14 73 36 70 Q58 73 62 92 Z" />
      <path className="court-gold" d="M28 73 L36 84 L44 73 L41 70 L36 77 L31 70 Z" />
      <text className="court-suit" x="36" y="89" textAnchor="middle">
        {suitSymbol}
      </text>

      <path className="court-dark" d="M22 45 Q18 59 24 67 Q23 56 26 45 Z" />
      <path className="court-dark" d="M50 45 Q54 59 48 67 Q49 56 46 45 Z" />
      <ellipse className="court-skin" cx="36" cy="49" rx="14" ry="16" />
      <path className="court-dark" d="M23 54 Q24 67 36 72 Q48 67 49 54 Q44 62 36 62 Q28 62 23 54 Z" />

      <path className="court-line" d="M26 43 Q30 40 34 43" />
      <path className="court-line" d="M38 43 Q42 40 46 43" />
      <circle className="court-eye" cx="30.5" cy="47" r="1.7" />
      <circle className="court-eye" cx="41.5" cy="47" r="1.7" />
      <path className="court-line" d="M36 47 Q34 54 33 56 Q36 58 39 56 Q38 54 36 47 Z" />
      <path className="court-dark" d="M28 58 Q32 55 36 58 Q40 55 44 58 Q40 62 36 60 Q32 62 28 58 Z" />
      <path className="court-mouth" d="M32 63 Q36 66 40 63" />

      <path
        className="court-gold"
        d="M20 30 L24 16 L32 24 L36 11 L40 24 L48 16 L52 30 Z"
      />
      <rect className="court-gold" x="20" y="27" width="32" height="6" rx="2" />
      <circle className="court-jewel" cx="36" cy="24" r="2.2" />
      <circle className="court-jewel" cx="29" cy="25" r="1.6" />
      <circle className="court-jewel" cx="43" cy="25" r="1.6" />
    </g>
  );
}

function QueenFigure({ suitSymbol }: { suitSymbol: string }) {
  return (
    <g>
      <path className="court-robe" d="M12 92 Q16 75 36 71 Q56 75 60 92 Z" />
      <path className="court-gold-line" d="M26 73 Q36 80 46 73" />
      <text className="court-suit" x="36" y="89" textAnchor="middle">
        {suitSymbol}
      </text>

      <path className="court-dark" d="M21 44 Q17 65 25 78 Q31 75 30 58 Z" />
      <path className="court-dark" d="M51 44 Q55 65 47 78 Q41 75 42 58 Z" />
      <ellipse className="court-skin" cx="36" cy="51" rx="12.5" ry="15" />
      <path className="court-dark" d="M22 44 Q25 30 36 30 Q47 30 50 44 Q44 37 36 37 Q28 37 22 44 Z" />

      <path className="court-line" d="M27 49 Q30 46 33 49" />
      <path className="court-line" d="M39 49 Q42 46 45 49" />
      <circle className="court-eye" cx="30" cy="52" r="1.5" />
      <circle className="court-eye" cx="42" cy="52" r="1.5" />
      <path className="court-line" d="M36 52 Q34 58 36 59" />
      <path className="court-mouth" d="M32 62 Q36 65 40 62" />

      <circle className="court-gold" cx="23.5" cy="57" r="1.6" />
      <circle className="court-gold" cx="48.5" cy="57" r="1.6" />
      <path
        className="court-gold"
        d="M23 39 L26 24 L33 31 L36 18 L39 31 L46 24 L49 39 Z"
      />
      <rect className="court-gold" x="23" y="36" width="26" height="6" rx="2" />
      <circle className="court-jewel" cx="36" cy="29" r="2" />
      <path className="court-gold-line" d="M28 68 Q36 73 44 68" />
    </g>
  );
}

function PrinceFigure({ suitSymbol }: { suitSymbol: string }) {
  return (
    <g>
      <path className="court-robe" d="M12 92 Q16 75 36 71 Q56 75 60 92 Z" />
      <path className="court-gold" d="M27 73 Q36 81 45 73" />
      <text className="court-suit" x="36" y="89" textAnchor="middle">
        {suitSymbol}
      </text>

      <path className="court-dark" d="M22 47 Q22 32 36 31 Q50 32 50 47 Q47 38 42 40 Q39 35 36 37 Q30 38 26 46 Z" />
      <ellipse className="court-skin" cx="36" cy="52" rx="12.5" ry="15" />
      <path className="court-feather" d="M46 33 Q54 18 60 26 Q53 27 49 38 Z" />

      <path className="court-line" d="M26 48 Q30 46 34 48" />
      <path className="court-line" d="M38 48 Q42 46 46 48" />
      <circle className="court-eye" cx="30" cy="52" r="1.6" />
      <circle className="court-eye" cx="42" cy="52" r="1.6" />
      <path className="court-line" d="M36 52 Q34 58 36 59" />
      <path className="court-mouth" d="M31 62 Q36 66 41 62" />

      <path className="court-gold" d="M24 40 Q30 27 36 26 Q42 27 48 40 L46 43 Q36 35 26 43 Z" />
      <path className="court-gold" d="M29 70 L36 78 L43 70 L40 68 L36 73 L32 68 Z" />
    </g>
  );
}

/** 大小王：小王银冠，大王金冠。 */
export function JokerCrown({ big }: { big: boolean }) {
  return (
    <svg
      className={`joker-art joker-art--${big ? "big" : "small"}`}
      viewBox="0 0 72 96"
      aria-hidden="true"
      focusable="false"
    >
      <circle className="joker-halo" cx="36" cy="50" r={big ? 30 : 27} />
      {big ? (
        <>
          <path
            className="joker-crown"
            d="M14 58 L19 26 L29 40 L36 16 L43 40 L53 26 L58 58 Z"
          />
          <rect className="joker-band" x="14" y="54" width="44" height="9" rx="3" />
          <circle className="joker-gem" cx="36" cy="30" r="3" />
          <circle className="joker-gem" cx="26" cy="37" r="2" />
          <circle className="joker-gem" cx="46" cy="37" r="2" />
          <path
            className="joker-sparkle"
            d="M36 68 L38 74 L44 76 L38 78 L36 84 L34 78 L28 76 L34 74 Z"
          />
        </>
      ) : (
        <>
          <path
            className="joker-crown"
            d="M20 56 L24 30 L31 41 L36 21 L41 41 L48 30 L52 56 Z"
          />
          <rect className="joker-band" x="20" y="53" width="32" height="7" rx="2.5" />
          <circle className="joker-gem" cx="36" cy="33" r="2.4" />
          <circle className="joker-gem" cx="29" cy="39" r="1.6" />
          <circle className="joker-gem" cx="43" cy="39" r="1.6" />
          <path
            className="joker-sparkle"
            d="M36 66 L37.5 71 L42 72.5 L37.5 74 L36 79 L34.5 74 L30 72.5 L34.5 71 Z"
          />
        </>
      )}
    </svg>
  );
}
