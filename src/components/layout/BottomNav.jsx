import { Link, useLocation } from 'react-router-dom'

const navItems = [
  { label: 'Dashboard', icon: 'dashboard', path: '/dashboard' },
  { label: 'Groups', icon: 'groups', path: '/groups' },
  { label: 'Bills', icon: 'receipt_long', path: '/bills' },
]

export default function BottomNav() {
  const location = useLocation()

  return (
    <nav className="bottom-nav" aria-label="Mobile navigation">
      <div className="bottom-nav__island">
        {navItems.map((item) => {
          const isActive = location.pathname.startsWith(item.path)
          return (
            <Link
              key={item.path}
              to={item.path}
              id={
                item.path === '/dashboard' ? 'tour-bottom-nav-dashboard' :
                item.path === '/groups' ? 'tour-bottom-nav-groups' :
                item.path === '/bills' ? 'tour-bottom-nav-bills' : undefined
              }
              className={`bottom-nav__item${isActive ? ' bottom-nav__item--active' : ''}`}
            >
              <span className="material-symbols-outlined bottom-nav__icon">{item.icon}</span>
              <span className="bottom-nav__label">{item.label}</span>
            </Link>
          )
        })}
      </div>
    </nav>
  )
}
