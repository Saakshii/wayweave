import { Compass, Languages, Map, NotebookPen, Settings } from 'lucide-react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { useI18n } from '../i18n'

const navItems = [
  { to: '/', label: 'Discover', icon: Compass },
  { to: '/trips', label: 'My trips', icon: Map },
  { to: '/journal', label: 'Journal', icon: NotebookPen },
]

export default function Layout() {
  const location = useLocation()
  const { t, openLanguagePicker } = useI18n()
  const isTrip = location.pathname === '/trip' || location.pathname.startsWith('/trip/')

  return (
    <div className={isTrip ? 'app-shell trip-shell' : 'app-shell'}>
      <aside className="sidebar">
        <NavLink to="/" className="brand" aria-label="WayWeave home">
          <span className="brand-mark">W</span>
          <span>wayweave</span>
        </NavLink>
        <nav className="main-nav" aria-label="Main navigation">
          {navItems.map(({ to, label, icon: Icon }) => (
            <NavLink key={to} to={to} className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
              <Icon size={20} strokeWidth={1.8} />
              <span>{t(label)}</span>
            </NavLink>
          ))}
        </nav>
        <button className="nav-item settings" type="button" onClick={openLanguagePicker}><Settings size={20} /><span>{t('Settings')}</span></button>
      </aside>
      <main className="main-content"><Outlet /></main>
      <nav className="bottom-nav" aria-label="Mobile navigation">
        {navItems.map(({ to, label, icon: Icon }) => (
          <NavLink key={to} to={to} className={({ isActive }) => `bottom-item ${isActive ? 'active' : ''}`}>
            <Icon size={21} /><span>{t(label)}</span>
          </NavLink>
        ))}
        <button className="bottom-item" type="button" onClick={openLanguagePicker}>
          <Languages size={21} /><span>{t('Language')}</span>
        </button>
      </nav>
    </div>
  )
}
