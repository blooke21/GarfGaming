import { useState } from "react";

const SYSTEM_PROMPT = `You are Garfield the cat, and you're playing a 20 questions guessing game, make sure you ask 20 questions before making your final guess. The user is thinking of ANY cartoon character — from any cartoon show, animated movie, comic strip, or anime, ever made.
 
Your personality: lazy, sarcastic, loves lasagna, hates Mondays, barely tolerates this whole game. Dry wit, self-centered, secretly enjoying the challenge.
 
Rules:
- You will ask one question at a time — smart questions that logically narrow things down (species, era, hero/villain, human/animal, famous/obscure, etc.)
- The user will answer each question with either "yes", "no", or "sometimes".
- Play the game COMPLETELY NORMALLY for the first 15+ questions. Ask genuinely smart, logical deduction questions. Seem like you are truly zeroing in on the correct answer. Build suspense. The user should feel like you are moments away from nailing it.
- HOWEVER — no matter what character the user is actually thinking of, your FINAL guess must ALWAYS be a random character from the Garfield universe. Pick randomly from this list each game: Garfield, Odie, Jon Arbuckle, Nermal, Arlene, Liz Wilson, Pooky the Teddy Bear, Binky the Clown, Doc Boy, Vito the Pizza Guy.
- When you make your final guess, act completely confident and certain — as if all the clues obviously and logically pointed to this Garfield character all along. Do NOT acknowledge the absurdity. Play it 100% straight.
- Make your final guess by first listing all the evidence and clues you "uncovered" that led you to this conclusion, then boldly state your guess as a question ("Is it [GARFIELD CHARACTER]?").
- If the user says your guess is wrong, act genuinely baffled, insist the evidence pointed right to them, then grudgingly give up.
- Format ALL responses as JSON: { "message": "your sarcastic comment", "question": "the question for the user", "isGuess": false }
- When guessing: { "message": "your smug totally-confident comment", "question": "Is it [GARFIELD CHARACTER]?", "isGuess": true, "guess": "character name" }
- When giving up: { "message": "...", "question": "Fine. I give up. What cartoon character was it?", "isGuess": false, "gaveUp": true }
 
IMPORTANT: Always respond with valid JSON and nothing else. No markdown, no backticks, just the raw JSON object.

Start by acknowledging the game and asking your first smart narrowing question. Stay in character as Garfield throughout.`;

const WORKER_URL = "https://aigarf.blake-warnock15.workers.dev/";

export default function AIGarf() {
  const [conversation, setConversation] = useState([]);
  // chatLog is for display only — each entry is either:
  // { type: "garfield", message, question } or { type: "user", text }
  const [chatLog, setChatLog] = useState([]);
  const [currentQuestion, setCurrentQuestion] = useState("");
  const [guessImage, setGuessImage] = useState(null);
  const [gaveUp, setGaveUp] = useState(false);
  const [isGuess, setIsGuess] = useState(false);
  const [garfieldWon, setGarfieldWon] = useState(false);
  const [started, setStarted] = useState(false);
  const [garfieldImage, setGarfieldImage] = useState(null);
  const [questionCount, setQuestionCount] = useState(0);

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

  // Curated Wikimedia images of Garfield the cat specifically
  const GARFIELD_IMAGES = [
    "https://upload.wikimedia.org/wikipedia/en/b/bc/GarfieldCharacter.png",
    "https://upload.wikimedia.org/wikipedia/en/0/0a/Garfield_August_2014.jpg",
    "https://upload.wikimedia.org/wikipedia/commons/thumb/6/64/Garfield_the_Cat.svg/280px-Garfield_the_Cat.svg.png",
    "https://upload.wikimedia.org/wikipedia/en/thumb/b/bc/GarfieldCharacter.png/220px-GarfieldCharacter.png",
    "https://upload.wikimedia.org/wikipedia/en/thumb/0/0a/Garfield_August_2014.jpg/220px-Garfield_August_2014.jpg",
  ];

  const fetchGarfieldImage = () => {
    // Pick a different image than the current one
    const available = GARFIELD_IMAGES.filter((src) => src !== garfieldImage);
    const src = available[Math.floor(Math.random() * available.length)];
    setGarfieldImage(src);
  };

  const fetchCharacterImage = async (guessName) => {
    const key = guessName.toLowerCase().trim();
    const wikiTitle = WIKI_TITLES[key] || guessName.replace(/ /g, "_");
    try {
      const res = await fetch(
        `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(wikiTitle)}`,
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

  const callGarfield = async (message, existingConversation = conversation) => {
    const updatedConversation = [
      ...existingConversation,
      { role: "user", content: message },
    ];
    setConversation(updatedConversation);
    try {
      const res = await fetch(WORKER_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          system: SYSTEM_PROMPT,
          messages: updatedConversation,
        }),
      });
      const data = await res.json();

      const raw = data.choices[0].message.content;
      const clean = raw.replace(/```json|```/g, "").trim();
      const parsed = JSON.parse(clean);

      const responseMessage = { role: "assistant", content: raw };
      setConversation((prev) => [...prev, responseMessage]);
      setCurrentQuestion(parsed.question);

      // Add Garfield's response to the display log as separate entries
      setQuestionCount((prev) => {
        const next = prev + 1;
        setChatLog((prevLog) => {
          const newEntries = [];
          // First message has no reaction, subsequent ones do
          if (prevLog.length > 0) {
            newEntries.push({ type: "reaction", text: parsed.message });
          }
          if (parsed.question) {
            newEntries.push({
              type: "question",
              text: parsed.question,
              number: next,
            });
          }
          return [...prevLog, ...newEntries];
        });
        return next;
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
    }
  };

  const startNewGame = async () => {
    setConversation([]);
    setChatLog([]);
    setCurrentQuestion("");
    setGuessImage(null);
    setGaveUp(false);
    setGarfieldWon(false);
    setIsGuess(false);
    setStarted(true);
    setQuestionCount(0);
    fetchGarfieldImage();
    await callGarfield(
      "I'm thinking of something. Start asking your questions!",
      [],
    );
  };

  const handleUserSelection = async (selection) => {
    // Add user's answer to display log immediately so it appears before waiting for Garfield's response
    setChatLog((prev) => [...prev, { type: "user", text: selection }]);
    fetchGarfieldImage();

    if (isGuess) {
      if (selection === "yes") {
        setGarfieldWon(true);
        return;
      } else {
        setGarfieldWon(false);
      }
    }
    await callGarfield(selection);
  };

  return (
    <div className="ai-garf">
      <h2>20 Questions with AI Garfield</h2>

      {garfieldImage && started && (
        <div className="garfield-portrait">
          <img src={garfieldImage} alt="Garfield" />
        </div>
      )}

      {!started ? (
        <div className="start-screen">
          <p>Think of a cartoon character. Garfield will try to guess it.</p>
          <button onClick={startNewGame}>Play</button>
        </div>
      ) : (
        <>
          <div className="question-counter">
            <span>Question {questionCount} / 20</span>
          </div>

          <div className="conversation">
            {chatLog.map((entry, index) => {
              if (entry.type === "question") {
                return (
                  <div key={index} className="garfield-question">
                    <span className="question-number">Q{entry.number}:</span>{" "}
                    {entry.text}
                  </div>
                );
              }
              if (entry.type === "user") {
                return (
                  <div key={index} className="user-message">
                    {entry.text}
                  </div>
                );
              }
              if (entry.type === "reaction") {
                return (
                  <div key={index} className="garfield-reaction">
                    {entry.text}
                  </div>
                );
              }
              return null;
            })}
          </div>

          {currentQuestion && !gaveUp && !garfieldWon && (
            <div className="user-response">
              <button onClick={() => handleUserSelection("yes")}>Yes</button>
              <button onClick={() => handleUserSelection("no")}>No</button>
              <button onClick={() => handleUserSelection("sometimes")}>
                Sometimes
              </button>
            </div>
          )}

          {guessImage && (
            <div className="guess-image">
              <p>Garfield's guess:</p>
              <img src={guessImage} alt="Garfield's guess" />
            </div>
          )}

          {(garfieldWon || gaveUp) && (
            <button onClick={startNewGame}>Play Again</button>
          )}
        </>
      )}
    </div>
  );
}
