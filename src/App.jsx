import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { useAuth } from './hooks/useAuth'
import Nav from './components/Nav'
import Login from './pages/Login'
import Dashboard from './pages/Dashboard'
import CheckIn from './pages/CheckIn'
import Squad from './pages/Squad'
import Battles from './pages/Battles'
import Profile from './pages/Profile'

function Protected({ children }) {
  const { user } = useAuth()
  return user ? children : <Navigate to="/login" replace />
}

export default function App() {
  const { user } = useAuth()
  return (
    <BrowserRouter>
      <div className="app">
        <Routes>
          <Route path="/login"   element={user ? <Navigate to="/" replace /> : <Login />} />
          <Route path="/"        element={<Protected><Dashboard /></Protected>} />
          <Route path="/checkin" element={<Protected><CheckIn /></Protected>} />
          <Route path="/squad"   element={<Protected><Squad /></Protected>} />
          <Route path="/battles" element={<Protected><Battles /></Protected>} />
          <Route path="/me"      element={<Protected><Profile /></Protected>} />
          <Route path="*"        element={<Navigate to="/" replace />} />
        </Routes>
        {user && <Nav />}
      </div>
    </BrowserRouter>
  )
}
