import { Link, useLocation } from 'react-router-dom'

const navItems = [
  { label: 'Dashboard', icon: 'dashboard', path: '/dashboard' },
  { label: 'Groups', icon: 'groups', path: '/groups' },
  { label: 'Bills', icon: 'receipt_long', path: '/bills' },
]

export default function BottomNav() {
  const location = useLocation()
  const isGroupDetail = !!location.pathname.match(/\/groups\/([^/]+)/)
  const navClassName = isGroupDetail ? 'bottom-nav bottom-nav--full' : 'bottom-nav'

  return (
    <nav className={navClassName} aria-label="Mobile navigation">
      <div className="bottom-nav__island">
        {navItems.map((item) => {
          const isActive = location.pathname.startsWith(item.path)
          return (
            <Link
              key={item.path}
              to={item.path}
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
