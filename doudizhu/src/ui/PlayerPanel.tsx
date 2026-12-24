import { CardBack } from "./CardView";
import { PlayerAvatar } from "./PlayerAvatar";

interface PlayerPanelProps {
  name: string;
  side: "left" | "right";
  role: "landlord" | "farmer" | null;
  balance: number;
  wins: number;
  losses: number;
  cardCount: number;
  isCurrent: boolean;
  bidding: boolean;
  bid: number | null;
  passed: boolean;
  phase: "bidding" | "doubling" | "playing" | "finished";
}

function bidText(bid: number | null, bidding: boolean, isCurrent: boolean): string {
  if (!bidding) return "";
  if (bid !== null) return bid === 0 ? "不叫" : `叫 ${bid} 分`;
  return isCurrent ? "叫分中…" : "等待叫分";
}

export function PlayerPanel({
  name,
  side,
  role,
  balance,
  wins,
  losses,
  cardCount,
  isCurrent,
  bidding,
  bid,
  passed,
  phase,
}: PlayerPanelProps) {
  const backs = Math.min(cardCount, 3);
  const text = bidText(bid, bidding, isCurrent);

  return (
    <section
      className={[
        "opponent",
        `opponent--${side}`,
        isCurrent ? "is-current" : "",
      ]
        .filter(Boolean)
        .join(" ")}
      aria-label={`${name}，积分 ${balance}，${cardCount} 张手牌`}
    >
      <div className="opponent-main">
        <PlayerAvatar role={role} name={name} size="lg" />
        <div className="opponent-body">
          <div className="player-identity">
            <div className="player-name-row">
              <span className="opponent-name">{name}</span>
              {role && (
                <span className={`role-tag role-tag--${role}`}>
                  {role === "landlord" ? "地主" : "农民"}
                </span>
              )}
              {isCurrent && <span className="turn-dot" aria-hidden="true" />}
            </div>
            <div className="player-meta">
              <span className="player-score">积分 {balance}</span>
              <span className="player-record">
                胜 {wins} 负 {losses}
              </span>
            </div>
          </div>
          <div className="opponent-cards">
            <div className="card-back-stack">
              {Array.from({ length: backs }, (_, index) => (
                <CardBack
                  key={index}
                  size="xs"
                  tone={role === "landlord" ? "red" : "blue"}
                />
              ))}
              {cardCount === 0 && <span className="empty-hand">出完了</span>}
            </div>
            <span className="count-badge">{cardCount} 张</span>
          </div>
        </div>
      </div>

      <div className="opponent-status">
        {phase === "finished" ? null : bidding ? (
          <span className={`bid-status ${text === "不叫" ? "is-pass" : ""}`}>{text}</span>
        ) : passed ? (
          <span className="pass-badge">不出</span>
        ) : isCurrent ? (
          <span className="thinking">
            {phase === "doubling" ? "考虑加倍…" : "思考中…"}
          </span>
        ) : (
          <span className="idle">&nbsp;</span>
        )}
      </div>
    </section>
  );
}
