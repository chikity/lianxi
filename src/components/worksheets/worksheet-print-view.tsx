import type { WorksheetChar, WorksheetStrokeData } from "./types";
import styles from "./worksheet.module.css";

const PRACTICE_CELLS = 6;

function StrokeStep({
  strokes,
  step,
  char,
}: {
  strokes: string[];
  step: number;
  char: string;
}) {
  return (
    <span
      className={styles.strokeStep}
      data-testid="stroke-step"
      aria-label={`${char}: stroke ${step} of ${strokes.length}`}
    >
      <svg viewBox="0 0 1024 1024" aria-hidden="true" focusable="false">
        {/* Stroke data is Y-up (glyph origin bottom-left); SVG is Y-down. */}
        <g transform="translate(0, 1024) scale(1, -1)">
          {strokes.slice(0, step).map((stroke, index) => (
            <path
              key={`${step}-${index}`}
              d={stroke}
              className={
                index === step - 1
                  ? styles.currentStroke
                  : styles.previousStroke
              }
            />
          ))}
        </g>
      </svg>
    </span>
  );
}

function TracingCell({
  char,
  strokeData,
}: {
  char: string;
  strokeData: WorksheetStrokeData | null;
}) {
  const strokes = strokeData?.strokes ?? [];

  return (
    <div
      className={`${styles.cell} ${styles.traceCell}`}
      aria-label={`Tracing guide for ${char}`}
    >
      {strokes.length > 0 ? (
        <svg viewBox="0 0 1024 1024" aria-hidden="true" focusable="false">
          {/* Stroke data is Y-up (glyph origin bottom-left); SVG is Y-down. */}
          <g transform="translate(0, 1024) scale(1, -1)">
            {strokes.map((stroke, index) => (
              <path
                key={`trace-${index}`}
                d={stroke}
                className={styles.traceStroke}
              />
            ))}
          </g>
        </svg>
      ) : (
        <span className={styles.faintGlyph}>{char}</span>
      )}
    </div>
  );
}

function WorksheetRow({ char }: { char: WorksheetChar }) {
  const strokes = char.strokeData?.strokes ?? [];

  return (
    <article
      className={styles.row}
      data-testid={`worksheet-char-${char.char}`}
      aria-label={`Practice ${char.char}`}
    >
      <div className={styles.rowHeading}>
        <span className={styles.charBadge}>{char.char}</span>
        {strokes.length > 0 ? (
          <div
            className={styles.strokeSequence}
            data-testid="stroke-sequence"
            aria-label={`Stroke order for ${char.char}`}
          >
            {strokes.map((_, index) => (
              <StrokeStep
                key={`${char.char}-${index}`}
                strokes={strokes}
                step={index + 1}
                char={char.char}
              />
            ))}
          </div>
        ) : (
          <p className={styles.noStrokes}>
            No stroke data for this character yet.
          </p>
        )}
      </div>

      <div className={styles.practiceGrid}>
        <TracingCell char={char.char} strokeData={char.strokeData} />
        {Array.from({ length: PRACTICE_CELLS }, (_, index) => (
          <div
            key={`${char.char}-practice-${index}`}
            className={`${styles.cell} ${styles.practiceCell}`}
            aria-hidden="true"
          />
        ))}
      </div>

      <p className={styles.rowCaption}>
        <span className={styles.pinyin}>{char.pinyin || "—"}</span>
        <span className={styles.meaning}>
          {char.meaning || `${char.strokeCount} strokes`}
        </span>
      </p>
    </article>
  );
}

export function WorksheetPrintView({ chars }: { chars: WorksheetChar[] }) {
  return (
    <section
      className={styles.paper}
      aria-label="Printable writing worksheet"
      data-testid="worksheet-print-view"
    >
      <header className={styles.paperHeader}>
        <div>
          <h2 className={styles.paperTitle}>Writing practice</h2>
          <p className={styles.paperMeta}>
            {chars.length} {chars.length === 1 ? "character" : "characters"} ·
            trace, then practise
          </p>
        </div>
        <p className={styles.paperMeta}>Name: ____________________ Date: ________</p>
      </header>

      {chars.map((char) => (
        <WorksheetRow key={`${char.id}-${char.char}`} char={char} />
      ))}
    </section>
  );
}
