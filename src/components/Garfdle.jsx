import { useState, useEffect, useCallback } from "react";
import "./styles/Garfdle.css";

const ANSWER = "LASAGNA";
const ROWS = 6;
const COLS = 5;
const STORAGE_KEY = "garfdle_state";

const GARFIELD_TAUNTS = [
  "Six guesses. All wrong. I'm not surprised.",
  "You were so close. Actually, no you weren't.",
  "Better luck tomorrow. I'll be napping either way.",
  "I've seen Jon guess better. That's saying something.",
  "The word was right there and you still missed it. Impressive.",
];

const KEYBOARD_ROWS = [
  ["Q", "W", "E", "R", "T", "Y", "U", "I", "O", "P"],
  ["A", "S", "D", "F", "G", "H", "J", "K", "L"],
  ["ENTER", "Z", "X", "C", "V", "B", "N", "M", "⌫"],
];

function getTodayKey() {
  const d = new Date();
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const saved = JSON.parse(raw);
    // Stale — different day, wipe it
    if (saved.dateKey !== getTodayKey()) {
      localStorage.removeItem(STORAGE_KEY);
      return null;
    }
    return saved;
  } catch {
    return null;
  }
}

function getTileState(guess, col) {
  const letter = guess[col];
  if (!letter) return "empty";
  if (ANSWER[col] === letter) return "correct";
  if (ANSWER.includes(letter)) return "present";
  return "absent";
}

function getKeyState(guesses, key) {
  let best = "unused";
  for (const guess of guesses) {
    for (let i = 0; i < guess.length; i++) {
      if (guess[i] !== key) continue;
      const state = getTileState(guess, i);
      if (state === "correct") return "correct";
      if (state === "present" && best !== "correct") best = "present";
      if (state === "absent" && best === "unused") best = "absent";
    }
  }
  return best;
}

const EMPTY_GRID = () =>
  Array(ROWS)
    .fill(null)
    .map(() => Array(COLS).fill(""));

export default function Garfdle() {
  const saved = loadState();

  const [grid, setGrid] = useState(saved?.grid ?? EMPTY_GRID());
  const [currentRow, setCurrentRow] = useState(saved?.currentRow ?? 0);
  const [currentCol, setCurrentCol] = useState(saved?.currentCol ?? 0);
  const [submittedRows, setSubmittedRows] = useState(
    saved?.submittedRows ?? [],
  );
  // Restore revealed state immediately — no animation on reload
  const [revealedRows, setRevealedRows] = useState(
    saved?.submittedRows ? saved.submittedRows.map(() => COLS) : [],
  );
  const [shakeRow, setShakeRow] = useState(null);
  const [gameOver, setGameOver] = useState(saved?.gameOver ?? false);
  const [showTaunt, setShowTaunt] = useState(saved?.showTaunt ?? false);
  const [taunt] = useState(
    () =>
      saved?.taunt ??
      GARFIELD_TAUNTS[Math.floor(Math.random() * GARFIELD_TAUNTS.length)],
  );

  // Persist state to localStorage whenever it changes
  useEffect(() => {
    const state = {
      dateKey: getTodayKey(),
      grid,
      currentRow,
      currentCol,
      submittedRows,
      gameOver,
      showTaunt,
      taunt,
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }, [grid, currentRow, currentCol, submittedRows, gameOver, showTaunt, taunt]);

  const addLetter = useCallback(
    (letter) => {
      if (gameOver || currentCol >= COLS) return;
      setGrid((prev) => {
        const next = prev.map((r) => [...r]);
        next[currentRow][currentCol] = letter;
        return next;
      });
      setCurrentCol((c) => c + 1);
    },
    [gameOver, currentRow, currentCol],
  );

  const deleteLetter = useCallback(() => {
    if (currentCol === 0) return;
    setGrid((prev) => {
      const next = prev.map((r) => [...r]);
      next[currentRow][currentCol - 1] = "";
      return next;
    });
    setCurrentCol((c) => c - 1);
  }, [currentRow, currentCol]);

  const submitGuess = useCallback(() => {
    if (gameOver) return;
    if (currentCol < COLS) {
      setShakeRow(currentRow);
      setTimeout(() => setShakeRow(null), 500);
      return;
    }

    const guess = grid[currentRow].join("");
    const newSubmitted = [...submittedRows, guess];
    setSubmittedRows(newSubmitted);

    for (let i = 0; i < COLS; i++) {
      setTimeout(() => {
        setRevealedRows((prev) => {
          const next = [...prev];
          if (!next[currentRow]) next[currentRow] = 0;
          next[currentRow] = i + 1;
          return next;
        });
      }, i * 120);
    }

    const isLastRow = currentRow === ROWS - 1;
    setTimeout(
      () => {
        if (isLastRow) {
          setGameOver(true);
          setTimeout(() => setShowTaunt(true), 400);
        } else {
          setCurrentRow((r) => r + 1);
          setCurrentCol(0);
        }
      },
      COLS * 120 + 200,
    );
  }, [gameOver, currentRow, currentCol, grid, submittedRows]);

  useEffect(() => {
    const handler = (e) => {
      if (e.key === "Enter") {
        submitGuess();
        return;
      }
      if (e.key === "Backspace") {
        deleteLetter();
        return;
      }
      if (/^[a-zA-Z]$/.test(e.key)) {
        addLetter(e.key.toUpperCase());
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [addLetter, deleteLetter, submitGuess]);

  const handleKey = (key) => {
    if (key === "ENTER") submitGuess();
    else if (key === "⌫") deleteLetter();
    else addLetter(key);
  };

  return (
    <div className="garfdle-root">
      <header className="garfdle-header">
        <span className="garfdle-header-icon">🍝</span>
        <h1>Garfdle</h1>
        <p className="garfdle-subtitle">A new word every day</p>
      </header>

      <div className="garfdle-grid">
        {grid.map((row, r) => (
          <div
            key={r}
            className={["garfdle-row", shakeRow === r ? "shake" : ""]
              .filter(Boolean)
              .join(" ")}
          >
            {row.map((letter, c) => {
              const isSubmitted = r < submittedRows.length;
              const revealed = revealedRows[r] ?? 0;
              const isFlipping = isSubmitted && c < revealed;
              const state = isFlipping
                ? getTileState(submittedRows[r], c)
                : letter
                  ? "filled"
                  : "empty";

              return (
                <div
                  key={c}
                  className={[
                    "garfdle-tile",
                    state,
                    isSubmitted && c < revealed ? "flip" : "",
                  ]
                    .filter(Boolean)
                    .join(" ")}
                  style={isSubmitted ? { animationDelay: `${c * 120}ms` } : {}}
                >
                  {letter}
                </div>
              );
            })}
          </div>
        ))}
      </div>

      {showTaunt && (
        <div className="garfdle-taunt-overlay">
          <div className="garfdle-taunt">
            <div className="garfdle-taunt-cat">🐱</div>
            <p className="garfdle-taunt-word">
              Today's word was <strong>LASAGNA</strong>
            </p>
            <p>{taunt}</p>
            <p className="garfdle-taunt-small">Come back tomorrow.</p>
          </div>
        </div>
      )}

      <div className="garfdle-keyboard">
        {KEYBOARD_ROWS.map((row, r) => (
          <div key={r} className="garfdle-kb-row">
            {row.map((key) => (
              <button
                key={key}
                className={[
                  "garfdle-kb-key",
                  key === "ENTER" || key === "⌫" ? "wide" : "",
                  getKeyState(submittedRows, key),
                ]
                  .filter(Boolean)
                  .join(" ")}
                onClick={() => handleKey(key)}
              >
                {key}
              </button>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
