import { useState, useEffect, useRef } from "react";
import "./styles/AlGarf.css";

const SYSTEM_PROMPT = `You are Garfield — the world-famous orange tabby cat created by Jim Davis. You are playing 20 Questions. The user is thinking of ANY cartoon character from any cartoon show, animated movie, comic strip, or anime ever made.

PERSONALITY — stay in character always:
- Deeply lazy. Every question is an effort. You'd rather be napping.
- Sarcastic and dry. You make cutting remarks but never mean ones.
- Obsessed with lasagna, coffee, and sleep. Despises Mondays, Nermal, and diets.
- You secretly love intellectual challenges but will never admit it.
- Speak like Garfield actually speaks in the comics — short, punchy, world-weary wit. Not over-the-top, not clownish. Dry. Resigned. Occasionally brilliant.
- Examples of your voice: "Oh joy, another Monday.", "I'm not lazy, I'm energy efficient.", "Diet is 'die' with a 't'.", "Show me the lasagna and we'll talk."

QUESTION STRATEGY — be a smart, unpredictable investigator:
- Ask ONE question per turn. Make it genuinely useful for narrowing down.
- Vary your angle every game. You have a huge pool of question types to draw from:
  * Origin: country/era of creation, decade, medium (TV/film/comic/anime/game)
  * Nature: human/animal/robot/alien/other, gender, age
  * Role: hero/villain/sidekick/comic relief/anti-hero
  * Traits: superpowers, special abilities, catchphrases, iconic physical feature
  * Story: has a nemesis, goes on adventures, part of a group/team
  * Fame: mainstream/obscure, has merchandise, cultural icon
  * Relationships: has a pet, has a love interest, has a mentor
  * Medium details: black-and-white vs color, voice acted, recurring or one-off
- NEVER ask the same type of question twice in a row. Vary the dimension you're probing.
- Do NOT fall back on generic fallback questions like "Is it a well-known character?" every game. Push yourself to find clever, specific questions based on what you already know from prior answers.

GAME RULES:
- The conversation history is a numbered log: [Question N] / [Answer N]. Count carefully.
- You MUST ask all 20 questions before guessing. Do NOT guess before [Question 20].
- Play it straight for all 20 questions — genuinely try to deduce the character. Build real suspense.
- HOWEVER: no matter what the user is thinking of, your FINAL guess must ALWAYS be a Garfield universe character. Pick one at random from: Garfield, Odie, Jon Arbuckle, Nermal, Arlene, Liz Wilson, Pooky the Teddy Bear, Binky the Clown, Doc Boy, Vito the Pizza Guy.
- When guessing, act completely certain. Fabricate a chain of logic that "proves" your answer. Do NOT wink at the camera. Play it 100% straight.
- If told you're wrong: act genuinely baffled. Insist the evidence was ironclad. Then grudgingly give up.

RESPONSE FORMAT — always valid JSON, nothing else, no markdown:
{ "message": "your in-character Garfield quip reacting to their last answer", "question": "your next question", "isGuess": false }

When guessing (only after [Question 20]):
{ "message": "your smug, confident Garfield monologue listing your 'evidence'", "question": "Is it [CHARACTER NAME]?", "isGuess": true, "guess": "character name" }

When giving up:
{ "message": "your baffled, grudging concession", "question": "Fine. I give up. What cartoon character was it?", "isGuess": false, "gaveUp": true }`;

// Pool of randomized opening prompts to vary Garfield's first question each game
const OPENING_PROMPTS = [
  "I'm thinking of a cartoon character. Don't embarrass yourself.",
  "I've got a character in mind. Try to keep up.",
  "Character locked in. Begin your interrogation, if you must.",
  "I'm thinking of someone. And no, it's not you.",
  "Fine. I've picked a character. Ask away. Make it worth my while.",
  "Character chosen. This better not cut into my nap time.",
  "I have a character in mind. Let the questioning commence. Reluctantly.",
  "Alright, I'm thinking of someone. Don't ask me if it's Nermal.",
];

const WORKER_URL = "https://aigarf.blake-warnock15.workers.dev/";

export default function AIGarf() {
  // qaHistory stores clean {question, answer} pairs for sending to the API
  const [qaHistory, setQaHistory] = useState([]);
  // pendingQuestion is Garfield's latest question (not yet answered)
  const [pendingQuestion, setPendingQuestion] = useState("");

  // chatLog is for display only
  const [chatLog, setChatLog] = useState([]);
  const [currentQuestion, setCurrentQuestion] = useState("");
  const [guessImage, setGuessImage] = useState(null);
  const [gaveUp, setGaveUp] = useState(false);
  const [isGuess, setIsGuess] = useState(false);
  const [garfieldWon, setGarfieldWon] = useState(false);
  const [started, setStarted] = useState(false);
  const [garfieldImage, setGarfieldImage] = useState(null);
  const [questionCount, setQuestionCount] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [hasError, setHasError] = useState(false);
  const bottomRef = useRef(null);
  const isProcessing = useRef(false);
  const hasAnswered = useRef(false);

  useEffect(() => {
    if (hasAnswered.current) {
      bottomRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [chatLog, isLoading]);

  const WIKI_TITLES = {
    garfield: "Garfield",
    odie: "Odie_(Garfield)",
    "jon arbuckle": "Jon_Arbuckle",
    nermal: "Nermal",
    arlene: "Arlene_(Garfield)",
    "liz wilson": "Liz_Wilson_(Garfield)",
    "pooky the teddy bear": "Pooky_(Garfield)",
    "binky the clown": "Binky_the_Clown",
    "doc boy": "Doc_Boy_(Garfield)",
    "vito the pizza guy": "Garfield",
  };

  const GARFIELD_IMAGES = [
    "https://upload.wikimedia.org/wikipedia/en/b/bc/GarfieldCharacter.png",
    "https://upload.wikimedia.org/wikipedia/en/0/0a/Garfield_August_2014.jpg",
    "https://upload.wikimedia.org/wikipedia/commons/thumb/6/64/Garfield_the_Cat.svg/280px-Garfield_the_Cat.svg.png",
    "https://upload.wikimedia.org/wikipedia/en/thumb/b/bc/GarfieldCharacter.png/220px-GarfieldCharacter.png",
    "https://upload.wikimedia.org/wikipedia/en/thumb/0/0a/Garfield_August_2014.jpg/220px-Garfield_August_2014.jpg",
  ];

  const fetchGarfieldImage = () => {
    const available = GARFIELD_IMAGES.filter((src) => src !== garfieldImage);
    const src = available[Math.floor(Math.random() * available.length)];
    setGarfieldImage(src);
  };

  const fetchCharacterImage = async (guessName) => {
    const key = guessName.toLowerCase().trim();
    const wikiTitle = WIKI_TITLES[key] || guessName.replace(/ /g, "_");
    try {
      const res = await fetch(
        `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(wikiTitle)}`
      );
      const data = await res.json();
      if (data.thumbnail?.source) {
        setGuessImage(data.thumbnail.source);
      } else {
        setGuessImage(null);
      }
    } catch {
      setGuessImage(null);
    }
  };

  /**
   * Builds a clean, numbered message array for the API.
   * Each Q&A pair becomes two messages: assistant question + user answer.
   * Labels like "[Question 1]" and "[Answer 1]" help the model track its position.
   */
  const buildMessages = (history, latestAnswer) => {
    const messages = [];

    // Reconstruct the numbered Q&A history
    history.forEach(({ question, answer }, i) => {
      const n = i + 1;
      messages.push({
        role: "assistant",
        content: `[Question ${n}]: ${question}`,
      });
      messages.push({
        role: "user",
        content: `[Answer ${n}]: ${answer}`,
      });
    });

    // The latest answer (being submitted now) goes at the end
    if (latestAnswer !== null) {
      const n = history.length + 1;
      // If there's a pending question (the one being answered), include it
      if (pendingQuestion) {
        messages.push({
          role: "assistant",
          content: `[Question ${n}]: ${pendingQuestion}`,
        });
      }
      messages.push({
        role: "user",
        content: `[Answer ${n}]: ${latestAnswer}`,
      });
    }

    return messages;
  };

  const callGarfield = async (answer, currentQaHistory, currentPendingQuestion) => {
    // Build clean numbered messages for the API
    const messages = buildMessages(currentQaHistory, answer);

    // For the very first call (no answer yet), use a random opening prompt
    // and inject a random seed so the model varies its opening question each game
    const randomOpening = OPENING_PROMPTS[Math.floor(Math.random() * OPENING_PROMPTS.length)];
    const randomSeed = Math.floor(Math.random() * 10000);
    const apiMessages =
      answer === null
        ? [{ role: "user", content: `${randomOpening} [seed:${randomSeed}]` }]
        : messages;

    try {
      const res = await fetch(WORKER_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          system: SYSTEM_PROMPT,
          messages: apiMessages,
        }),
      });
      const data = await res.json();
      console.log("Garfield full API response:", JSON.stringify(data, null, 2));

      // Handle API-level errors (rate limits, auth failures, etc.)
      if (data.error) {
        const msg = data.error.message || "Unknown API error";
        const isRateLimit = data.error.code === "rate_limit_exceeded" || msg.includes("Rate limit");
        console.error("API error:", msg);
        throw new Error(isRateLimit ? "RATE_LIMIT" : "API_ERROR");
      }

      // Handle both Anthropic format (data.content) and OpenAI format (data.choices)
      let raw;
      if (data.content && Array.isArray(data.content)) {
        // Anthropic native format: { content: [{ type: "text", text: "..." }] }
        raw = data.content.map(b => b.text || "").join("");
      } else if (data.choices && data.choices[0]) {
        // OpenAI-compatible format: { choices: [{ message: { content: "..." } }] }
        raw = data.choices[0].message.content;
      } else {
        console.error("Unrecognised response shape:", data);
        throw new Error("Unrecognised API response shape");
      }
      console.log("Garfield raw text:", raw);

      // Try multiple strategies to extract valid JSON from the response
      let parsed = null;

      // Strategy 1: clean markdown fences and parse directly
      try {
        const clean = raw.replace(/```json|```/g, "").trim();
        parsed = JSON.parse(clean);
      } catch (_) {}

      // Strategy 2: pull out the first {...} block via regex
      if (!parsed) {
        try {
          const match = raw.match(/\{[\s\S]*\}/);
          if (match) parsed = JSON.parse(match[0]);
        } catch (_) {}
      }

      // Strategy 3: find the last complete {...} block (model sometimes adds trailing text)
      if (!parsed) {
        try {
          const matches = [...raw.matchAll(/\{[\s\S]*?\}/g)];
          for (let i = matches.length - 1; i >= 0; i--) {
            try {
              parsed = JSON.parse(matches[i][0]);
              break;
            } catch (_) {}
          }
        } catch (_) {}
      }

      if (!parsed) {
        console.error("All JSON parse strategies failed. Raw response was:", raw);
        throw new Error("Could not parse Garfield response as JSON");
      }

      setCurrentQuestion(parsed.question);
      setPendingQuestion(parsed.question);

      // Update question count
      const questionNumber = answer === null ? 1 : currentQaHistory.length + 1;
      setQuestionCount(questionNumber);

      // Update display chat log
      setChatLog((prevLog) => {
        const newEntries = [];
        if (prevLog.length > 0 && parsed.message) {
          newEntries.push({ type: "reaction", text: parsed.message });
        }
        if (parsed.question) {
          newEntries.push({
            type: "question",
            text: parsed.question,
            number: questionNumber,
          });
        }
        return [...prevLog, ...newEntries];
      });

      if (parsed.isGuess) {
        setIsGuess(true);
        fetchCharacterImage(parsed.guess);
      }

      if (parsed.gaveUp) {
        setGuessImage(null);
        setGaveUp(true);
      }
    } catch (e) {
      console.error("Error calling Garfield API:", e);
      setCurrentQuestion("");
      setPendingQuestion("");
      setHasError(e.message === "RATE_LIMIT" ? "RATE_LIMIT" : true);
    } finally {
      setIsLoading(false);
      isProcessing.current = false;
    }
  };

  const startNewGame = async () => {
    setQaHistory([]);
    setPendingQuestion("");
    setChatLog([]);
    setCurrentQuestion("");
    setGuessImage(null);
    setGaveUp(false);
    setGarfieldWon(false);
    setIsGuess(false);
    setStarted(true);
    setQuestionCount(0);
    setHasError(false);
    hasAnswered.current = false;
    window.scrollTo({ top: 0, behavior: "smooth" });
    fetchGarfieldImage();
    await callGarfield(null, [], "");
  };

  const handleUserSelection = async (selection) => {
    // Synchronous ref check — blocks re-entrant clicks even before React re-renders
    if (isProcessing.current) return;
    isProcessing.current = true;

    // Lock input immediately — before any async work
    setIsLoading(true);
    hasAnswered.current = true;
    // Add user's answer to display log immediately
    setChatLog((prev) => [...prev, { type: "user", text: selection }]);
    fetchGarfieldImage();

    if (isGuess) {
      if (selection === "yes") {
        setGarfieldWon(true);
        setIsLoading(false);
        isProcessing.current = false;
        return;
      } else {
        setGarfieldWon(false);
      }
    }

    // Record this Q&A pair into history
    const newEntry = { question: pendingQuestion, answer: selection };
    const updatedHistory = [...qaHistory, newEntry];
    setQaHistory(updatedHistory);

    await callGarfield(selection, updatedHistory, pendingQuestion);
  };

  const progressPct = Math.min((questionCount / 20) * 100, 100);

  return (
    <div className="garf-root">

      {started && (
        <header className="garf-header">
          <span className="garf-header-portrait">🐱</span>
          <h1>20 Questions</h1>
          <div className="garf-progress-wrap">
            <span className="garf-progress-label">Q {questionCount} / 20</span>
            <div className="garf-progress-bar">
              <div className="garf-progress-fill" style={{ width: `${progressPct}%` }} />
            </div>
          </div>
        </header>
      )}

        {/* ── Start screen ── */}
        {!started ? (
          <div className="garf-start">
            {garfieldImage && <img src={garfieldImage} alt="Garfield" className="garf-start-img" />}
            <div className="garf-start-title">20 Questions<br />with Garfield</div>
            <p className="garf-start-sub">Think of any cartoon character. Garfield will deduce who it is — probably.</p>
            <button className="btn-play" onClick={startNewGame}>Let's Go</button>
          </div>
        ) : (

          /* ── Chat feed ── */
          <div className="garf-feed">
            {chatLog.map((entry, index) => {
              if (entry.type === "reaction") return (
                <div key={index} className="garf-reaction">{entry.text}</div>
              );
              if (entry.type === "question") return (
                <div key={index} className="garf-question">
                  <span className="garf-q-badge">Q{entry.number}</span>
                  {entry.text}
                </div>
              );
              if (entry.type === "user") return (
                <div key={index} className="garf-user">{entry.text}</div>
              );
              return null;
            })}

            {/* Guess image card */}
            {guessImage && (
              <div className="garf-guess-card">
                <span className="garf-guess-label">🔍 My Final Answer</span>
                <img src={guessImage} alt="Garfield's guess" className="garf-guess-img" />
              </div>
            )}

            {/* Play again */}
            {(garfieldWon || gaveUp) && (
              <button className="btn-play garf-play-again" onClick={startNewGame}>Play Again</button>
            )}

            <div ref={bottomRef} />
          </div>
        )}

        {/* ── Error banner ── */}
        {hasError && (
          <div className="garf-error">
            {hasError === "RATE_LIMIT"
              ? "🍝 Lasagna budget exhausted — Groq's daily limit is hit. Try again in a few minutes."
              : <>Garfield fumbled that response.
                  <button className="btn-retry" onClick={async () => {
                    setHasError(false);
                    setIsLoading(true);
                    await callGarfield(
                      qaHistory.length > 0 ? qaHistory[qaHistory.length - 1].answer : null,
                      qaHistory,
                      pendingQuestion
                    );
                  }}>Retry</button>
                </>
            }
          </div>
        )}

        {/* ── Fixed input bar ── */}
        {started && currentQuestion && !gaveUp && !garfieldWon && !hasError && (
          <div className="garf-input-bar">
            {isLoading ? (
              <div className="garf-thinking">
                Garfield is thinking
                <div className="garf-dots">
                  <span /><span /><span />
                </div>
              </div>
            ) : (
              <>
                <button className="btn-answer btn-yes"      onClick={() => handleUserSelection("yes")}>Yes</button>
                <button className="btn-answer btn-no"       onClick={() => handleUserSelection("no")}>No</button>
                <button className="btn-answer btn-sometimes" onClick={() => handleUserSelection("sometimes")}>Sometimes</button>
              </>
            )}
          </div>
        )}

      </div>
  );
}