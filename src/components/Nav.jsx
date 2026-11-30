import { Link, useLocation } from "react-router-dom";

export default function Nav() {
  const location = useLocation();

  const links = [
    { to: "/twentyquestions", label: "20 Questions", live: true },
    { to: "/garfdle", label: "Garfdle", live: true },
  ];

  return (
    <nav className="topnav">
      <Link to="/" className="topnav-logo">
        <span className="topnav-logo-icon">🍝</span>
        GarfGaming
      </Link>

      <ul className="topnav-links">
        {links.map(({ to, label, live }) => (
          <li key={to}>
            <Link
              to={live ? to : "#"}
              className={[
                "topnav-link",
                location.pathname === to ? "active" : "",
                !live ? "disabled" : "",
              ]
                .filter(Boolean)
                .join(" ")}
              onClick={(e) => !live && e.preventDefault()}
              title={!live ? "Coming soon" : undefined}
            >
              {label}
            </Link>
          </li>
        ))}
        <li>
          {/* Plain <a>: Brawl is a static page outside the React router */}
          <a href="/brawl/" className="topnav-link">
            Pokémon Brawl
          </a>
        </li>
      </ul>
    </nav>
  );
}
