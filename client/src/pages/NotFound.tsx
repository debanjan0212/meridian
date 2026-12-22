import { Link } from "react-router-dom"

export default function NotFound() {
  return (
    <div className="wrap stack" style={{ padding: "80px 24px", gap: 20 }}>
      <p className="kicker">Page not found</p>
      <h1 className="h1">This road goes <em className="gold">nowhere</em></h1>
      <p className="muted" style={{ margin: 0 }}>The link may be old or typed wrong.</p>
      <div className="row">
        <Link to="/plan" className="btn primary">Plan a trip</Link>
        <Link to="/explore" className="btn">Explore by season</Link>
      </div>
    </div>
  )
}
