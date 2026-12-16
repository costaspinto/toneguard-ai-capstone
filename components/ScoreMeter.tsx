"use client";

type ScoreMeterProps = { score: number };

export function ScoreMeter({ score }: ScoreMeterProps) {
  const safeScore = Number.isFinite(score) ? Math.min(Math.max(Math.round(score), 0), 100) : 0;
  const status = safeScore >= 85 ? "Strong" : safeScore >= 65 ? "On track" : "Needs a look";
  const toneClass = safeScore >= 85 ? "strong" : safeScore >= 65 ? "steady" : "attention";

  return (
    <div
      className="score-meter"
      role="meter"
      aria-label="Overall message health score"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={safeScore}
      aria-valuetext={`${safeScore} out of 100, ${status}`}
    >
      <svg viewBox="0 0 120 70" aria-hidden="true">
        <path className="meter-track" d="M 12 62 A 48 48 0 0 1 108 62" pathLength="100" />
        <path
          className={`meter-value ${toneClass}`}
          d="M 12 62 A 48 48 0 0 1 108 62"
          pathLength="100"
          style={{ strokeDasharray: `${safeScore} 100` }}
        />
      </svg>
      <span className="meter-label">{status}</span>
    </div>
  );
}
