import { Navigate, Route, Routes } from 'react-router-dom'
import Layout from './components/Layout'
import CreateTripPage from './pages/CreateTripPage'
import HomePage from './pages/HomePage'
import JournalPage from './pages/JournalPage'
import TripsPage from './pages/TripsPage'
import WorkspacePage from './pages/WorkspacePage'

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route path="/" element={<HomePage />} />
        <Route path="/trip/new" element={<CreateTripPage />} />
        <Route path="/trip/:tripId" element={<WorkspacePage />} />
        <Route path="/trip" element={<WorkspacePage />} />
        <Route path="/trips" element={<TripsPage />} />
        <Route path="/journal" element={<JournalPage />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
