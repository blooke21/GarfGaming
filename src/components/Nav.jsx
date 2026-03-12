import { Link } from "react-router-dom";

export default function Nav() {
  return (
    <ul className="games">
      <li>
        <Link to="/twentyquestions">Play 20 Questions with AI Garfield</Link>
      </li>
      <li className="comming-soon">
        <Link to="/garfdle">See if you can guess today's word</Link>
      </li>
    </ul>
  );
}
