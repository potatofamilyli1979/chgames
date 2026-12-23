/** 结算弹窗里的胜利奖章（原创 SVG）。 */
export function VictoryMedal() {
  return (
    <svg className="victory-medal-svg" viewBox="0 0 140 170" aria-hidden="true">
      <path
        d="M42 74 L21 164 L49 148 L69 164 L69 82 Z"
        fill="#a92724"
        stroke="#ebc35c"
        strokeWidth="2"
      />
      <path
        d="M98 74 L119 164 L91 148 L71 164 L71 82 Z"
        fill="#cf392d"
        stroke="#ebc35c"
        strokeWidth="2"
      />
      <circle cx="70" cy="64" r="48" fill="#d9a637" stroke="#6f4a16" strokeWidth="4" />
      <circle cx="70" cy="64" r="41" fill="#f4d36d" stroke="#fff0a8" strokeWidth="3" />
      <circle cx="70" cy="64" r="32" fill="none" stroke="#b6842a" strokeWidth="2" />
      <path
        d="M70 99 L59 116 L36 119 L53 134 L48 156 L70 144 L92 156 L87 134 L104 119 L81 116 Z"
        fill="#fff2b0"
        opacity="0.32"
      />
      <text
        x="70"
        y="80"
        textAnchor="middle"
        fontSize="38"
        fontWeight="800"
        fill="#6f3d10"
        fontFamily="'Songti SC', 'STSong', 'SimSun', serif"
      >
        胜
      </text>
      <path
        d="M35 47 Q47 27 70 20"
        fill="none"
        stroke="#fff7cf"
        strokeWidth="5"
        strokeLinecap="round"
        opacity="0.8"
      />
    </svg>
  );
}
