import {
  CHARACTERS,
  getCharacter,
  type CharacterId,
} from "../characters";
import { DIFFICULTY_OPTIONS } from "../settings";
import type { Difficulty, GameState } from "../core/types";
import { isTauriRuntime } from "../runtime";
import { assetUrl } from "./assetUrl";
import { characterAvatarUrl } from "./characterAvatars";

export function CharacterSelect({
  selected,
  opponents,
  difficulty,
  savedGame,
  onSelect,
  onReroll,
  onDifficultyChange,
  onStart,
  onOpenSettings,
  onPlayIntro,
  onResumeSaved,
}: {
  selected: CharacterId;
  opponents: CharacterId[];
  difficulty: Difficulty;
  savedGame: GameState | null;
  onSelect: (id: CharacterId) => void;
  onReroll: () => void;
  onDifficultyChange: (difficulty: Difficulty) => void;
  onStart: () => void;
  onOpenSettings: () => void;
  onPlayIntro: (id: CharacterId) => void;
  onResumeSaved: () => void;
}) {
  const hero = getCharacter(selected) ?? CHARACTERS[0];
  return (
    <div className="dw-pick" data-testid="character-select">
      <div
        className="dw-pick__bg"
        style={{ backgroundImage: `url(${assetUrl("art/cover.webp")})` }}
        aria-hidden="true"
      />
      <header className="dw-pick__top">
        <div className="dw-pick__top-left">
          {!isTauriRuntime() && (
            <a className="dw-backlink" href="../" aria-label="返回棋牌大厅">
              ← <span>棋牌大厅</span>
            </a>
          )}
          <span className="dw-pick__brand">
            <span className="dw-pick__seal">富</span>
            大富翁
          </span>
        </div>
        <button
          type="button"
          className="dw-btn dw-btn--small"
          onClick={onOpenSettings}
          data-action="open-settings"
        >
          设置
        </button>
      </header>

      <main className="dw-pick__main">
        <section className="dw-pick__intro">
          <p className="dw-eyebrow">水浒四杰 · 长安争富</p>
          <h1>富甲天下</h1>
          <p className="dw-pick__lead">
            选一位水浒人物上场，与三位电脑对手沿长安城四十八格掷骰行棋。买地、升级、收租、抽事件卡，
            直到对手全部破产，成为最后的富翁。
          </p>
          {savedGame && (
            <button
              type="button"
              className="dw-resume-banner"
              onClick={onResumeSaved}
              data-action="resume-saved"
            >
              <span className="dw-resume-banner__dot" />
              <span>
                <strong>继续上一局</strong>
                <small>
                  第 {savedGame.round} 轮 · {savedGame.players[savedGame.humanSeat ?? 0].name} ·
                  现银 {savedGame.players[savedGame.humanSeat ?? 0].cash.toLocaleString("zh-CN")} 两
                </small>
              </span>
              <span aria-hidden="true">→</span>
            </button>
          )}
        </section>

        <div className="dw-pick__grid">
          <section className="dw-pick__hero" aria-label="当前选中角色">
            <div className="dw-pick__portrait">
              <img
                src={characterAvatarUrl(hero.id) ?? undefined}
                alt={`${hero.name}头像`}
                draggable={false}
              />
              <span className="dw-pick__portrait-name">{hero.name}</span>
            </div>
            <div className="dw-pick__hero-copy">
              <p className="dw-eyebrow">{hero.nickname} · {hero.gender === "female" ? "女" : "男"}</p>
              <h2>{hero.name}</h2>
              <p className="dw-pick__motto">“{hero.motto}”</p>
              <button
                type="button"
                className="dw-btn dw-btn--small dw-btn--ghost"
                onClick={() => onPlayIntro(hero.id)}
                data-action="play-intro"
              >
                ▶ 听开场白
              </button>
            </div>
          </section>

          <section className="dw-pick__roster" aria-label="水浒角色">
            <div className="dw-pick__roster-head">
              <div>
                <p className="dw-eyebrow">本局上场四人</p>
                <h2>选一位水浒人物</h2>
              </div>
              <span className="dw-pick__count">{CHARACTERS.length} 选 1</span>
            </div>
            <div className="dw-roster-grid">
              {CHARACTERS.map((character) => {
                const active = character.id === selected;
                return (
                  <button
                    key={character.id}
                    type="button"
                    className={`dw-roster-card ${active ? "is-selected" : ""}`}
                    onClick={() => onSelect(character.id)}
                    aria-pressed={active}
                    data-character={character.id}
                  >
                    <img
                      src={characterAvatarUrl(character.id) ?? undefined}
                      alt={`${character.name}头像`}
                      draggable={false}
                    />
                    <span>{character.name}</span>
                  </button>
                );
              })}
            </div>

            <div className="dw-opponents">
              <div className="dw-opponents__head">
                <div>
                  <p className="dw-eyebrow">本局对手</p>
                  <h3>三位电脑角色</h3>
                </div>
                <button
                  type="button"
                  className="dw-linkbtn"
                  onClick={onReroll}
                  data-action="reroll-opponents"
                >
                  换一批
                </button>
              </div>
              <div className="dw-opponents__list">
                {opponents.map((id) => {
                  const opponent = getCharacter(id);
                  if (!opponent) return null;
                  return (
                    <div key={id} className="dw-opponent" data-opponent={id}>
                      <img
                        src={characterAvatarUrl(id) ?? undefined}
                        alt={`${opponent.name}头像`}
                        draggable={false}
                      />
                      <span>
                        <strong>{opponent.name}</strong>
                        <small>{opponent.nickname}</small>
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>
        </div>
      </main>

      <footer className="dw-pick__bar">
        <div className="dw-pick__difficulty">
          <span className="dw-eyebrow">电脑难度</span>
          <div className="dw-segments" role="group" aria-label="电脑难度">
            {DIFFICULTY_OPTIONS.map((option) => (
              <button
                key={option.value}
                type="button"
                className={`dw-segment ${difficulty === option.value ? "is-selected" : ""}`}
                aria-pressed={difficulty === option.value}
                onClick={() => onDifficultyChange(option.value)}
                data-difficulty={option.value}
              >
                {option.label}
              </button>
            ))}
          </div>
          <span className="dw-pick__difficulty-hint">
            {DIFFICULTY_OPTIONS.find((option) => option.value === difficulty)?.hint}
          </span>
        </div>
        <button
          type="button"
          className="dw-btn dw-btn--primary dw-btn--start"
          onClick={onStart}
          data-action="start-game"
        >
          开始对局
          <span aria-hidden="true">→</span>
        </button>
      </footer>
    </div>
  );
}
