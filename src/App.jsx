import {
  BrowserRouter,
  Routes,
  Route,
  useLocation,
  Link,
} from "react-router-dom";
import GameZone from "./components/Garfdle";
import AIGarf from "./components/AIGarf";
import Nav from "./components/Nav";

function AppShell() {
  const location = useLocation();

  console.log(
    `%c
  ██████████████████████████████████
  ██                              ██
  ██   /\\_/\\   GARFGAMING         ██
  ██  ( o.o )  garfield-powered   ██
  ██   > ^ <   games for all      ██
  ██  /|   |\\                     ██
  ██ (_|   |_)  I hate Mondays.   ██
  ██                              ██
  ██████████████████████████████████
`,
    "color: #f2811d; font-family: monospace; font-size: 11px; line-height: 1.2;",
  );

  const date = new Date();
  const isMonday = date.getDay() === 1;
  const isDev = import.meta.env.DEV;

  const storedDateString = localStorage.getItem("date");
  const storedDate = storedDateString ? JSON.parse(storedDateString) : null;
  if (
    !storedDate ||
    storedDate.month !== date.getMonth() ||
    storedDate.day !== date.getDate()
  ) {
    localStorage.setItem(
      "date",
      JSON.stringify({ month: date.getMonth(), day: date.getDate() }),
    );
  }

  if (isMonday && !isDev) {
    return (
      <div className="site-wrapper">
        <Nav />
        <main className="monday-screen">
          <div className="monday-inner">
            <span className="monday-icon">😾</span>
            <h1 className="monday-title">It's Monday.</h1>
            <p className="monday-sub">
              No gaming on Mondays. Garfield's orders.
              <br />
              Come back tomorrow — he'll still be napping.
            </p>
            {/* Browsers only allow autoplay when muted; controls let visitors unmute */}
            <video
              className="monday-video"
              src="/monday.mp4"
              autoPlay
              muted
              loop
              playsInline
              controls
            />
          </div>
        </main>
        <footer className="site-footer">
          <span>© {new Date().getFullYear()} GarfGaming</span>
          <span className="footer-dot">·</span>
          <span>Made with lasagna & code</span>
        </footer>
      </div>
    );
  }

  return (
    <div className="site-wrapper">
      <Nav />

      <Routes>
        <Route
          path="/"
          element={
            <main className="home">
              <section className="hero">
                <div className="hero-inner">
                  <p className="hero-eyebrow">🐱 Welcome to</p>
                  <h1 className="hero-title">GarfGaming</h1>
                  <p className="hero-sub">
                    We be Garfing, we be Gaming
                  </p>
                </div>
                <div className="hero-stripe" aria-hidden="true" />
              </section>

              <section className="games-section">
                <h2 className="section-label">Choose Your Game</h2>
                <div className="game-grid">
                  <Link to="/twentyquestions" className="game-card">
                    <div className="game-card-icon">🐱</div>
                    <div className="game-card-body">
                      <h3>20 Questions</h3>
                      <p>
                        Think of any cartoon character. Garfield will ask 20
                        questions — then guess hilariously wrong.
                      </p>
                      <span className="game-card-cta">Play now →</span>
                    </div>
                  </Link>

                  <Link to="/garfdle" className="game-card">
                    <div className="game-card-icon">🍝</div>
                    <div className="game-card-body">
                      <h3>Garfdle</h3>
                      <p>
                        Guess the Garfield comic strip word of the day. A new
                        puzzle every 24 hours.
                      </p>
                      <span className="game-card-cta">Play now →</span>
                    </div>
                  </Link>
                  {/* Plain <a>: Brawl is a static page in public/brawl, outside the React router */}
                  <a href="/brawl/" className="game-card">
                    <div className="game-card-icon">⚔️</div>
                    <div className="game-card-body">
                      <h3>Pokémon Brawl</h3>
                      <p>
                        Upload two teams and watch them auto-battle. Same two
                        teams, same result, every time.
                      </p>
                      <span className="game-card-cta">Play now →</span>
                    </div>
                  </a>
                </div>
              </section>
            </main>
          }
        />

        <Route path="/twentyquestions" element={<AIGarf />} />
        <Route path="/garfdle" element={<GameZone />} />
      </Routes>

      <footer className="site-footer">
        <span>© {new Date().getFullYear()} GarfGaming</span>
        <span className="footer-dot">·</span>
        <span>Made with lasagna & love</span>
      </footer>
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AppShell />
    </BrowserRouter>
  );
}
