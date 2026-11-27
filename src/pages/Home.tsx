import { Link } from 'react-router-dom'

export default function Home() {
  return (
    <div className="flex flex-col items-center gap-6 pt-10 text-center">
      <div className="text-7xl">📖</div>
      <h1 className="text-3xl font-black">Memorizer</h1>
      <p className="max-w-sm text-muted">Hide the Word in your heart. Pick verses, play, and review a little every day.</p>
      <Link to="/bible" className="btn">Start a memory</Link>
      <p className="text-sm text-muted">No memories yet. Pick some verses in the Bible tab.</p>
    </div>
  )
}
