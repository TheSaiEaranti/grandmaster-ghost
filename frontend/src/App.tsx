import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { Landing } from './pages/Landing'
import { Lobby } from './pages/Lobby'
import { Play } from './pages/Play'
import { PlayVsGhost } from './pages/PlayVsGhost'
import { Scout } from './pages/Scout'
import { Watch } from './pages/Watch'

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/lobby" element={<Lobby />} />
        <Route path="/scout" element={<Scout />} />
        <Route path="/play/:gameId" element={<Play />} />
        <Route path="/play-vs-ghost/:gameId" element={<PlayVsGhost />} />
        <Route path="/watch/:gameId" element={<Watch />} />
      </Routes>
    </BrowserRouter>
  )
}
