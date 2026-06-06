import { useState } from 'react'
import { NavLink, useNavigate } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import Modal from '../ui/Modal'

/* eslint-disable-next-line no-unused-vars */
export default function Sidebar({ isOpen, onClose, onCreateGroup }) {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const [showSignOutConfirm, setShowSignOutConfirm] = useState(false)

  const navItems = [
    {
      label: 'Dashboard',
      caption: 'Overview & balances',
      icon: 'dashboard',
      path: '/dashboard',
    },
    {
      label: 'Groups',
      caption: 'Circles & invites',
      icon: 'groups',
      path: '/groups',
    },
    {
      label: 'Bills',
      caption: 'Expenses & history',
      icon: 'receipt_long',
      path: '/bills',
    },
  ]

  function handleLogout() {
    logout()
    navigate('/login')
  }

  return (
    <>
      {/* Mobile overlay backdrop */}
      {isOpen && (
        <div
          className="sidebar-backdrop"
          onClick={onClose}
        />
      )}

      {/* Sidebar */}
      <aside className={`app-sidebar${isOpen ? ' app-sidebar--open' : ''}`}>
        {/* Logo */}
        <div className="sidebar-logo">
          <h1 className="sidebar-logo__title">KalapHati</h1>
          <p className="sidebar-logo__subtitle">Effortless shared expenses</p>
        </div>

        {/* Nav */}
        <nav className="sidebar-nav">
          {navItems.map((item) => (
            <NavLink
              key={item.path}
              to={item.path}
              id={
                item.path === '/dashboard' ? 'tour-nav-dashboard' :
                item.path === '/groups' ? 'tour-nav-groups' :
                item.path === '/bills' ? 'tour-nav-bills' : undefined
              }
              onClick={onClose}
              className={({ isActive }) =>
                `sidebar-nav__item${isActive ? ' sidebar-nav__item--active' : ''}`
              }
            >
              {({ isActive }) => (
                <>
                  <span className={`material-symbols-outlined sidebar-nav__icon${isActive ? ' sidebar-nav__icon--active' : ''}`}>
                    {item.icon}
                  </span>
                  <div>
                    <p className="sidebar-nav__label">{item.label}</p>
                    <p className="sidebar-nav__caption">{item.caption}</p>
                  </div>
                </>
              )}
            </NavLink>
          ))}
        </nav>

        {/* Bottom: User + Sign Out */}
        <div className="sidebar-footer">
          <div className="sidebar-footer__user-card">
            <div className="sidebar-footer__avatar">
              {user?.username?.charAt(0)?.toUpperCase() || '?'}
            </div>
            <div className="sidebar-footer__user-info">
              <p className="sidebar-footer__username">{user?.username || 'Guest'}</p>
              <p className="sidebar-footer__signed-in">Signed in</p>
            </div>
          </div>

          <button onClick={() => setShowSignOutConfirm(true)} className="sidebar-footer__signout-btn">
            <span className="material-symbols-outlined">logout</span>
            Sign Out
          </button>
        </div>
      </aside>

      {/* Sign Out Confirmation Modal */}
      <Modal isOpen={showSignOutConfirm} onClose={() => setShowSignOutConfirm(false)} title="Sign Out" size="sm">
        <div className="modal-content" style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
          <p style={{ fontSize: '15px', color: 'var(--color-on-surface-variant)', margin: 0 }}>
            Are you sure you want to sign out? You will need to enter your PIN to sign back in.
          </p>
          <div className="modal-actions" style={{ justifyContent: 'flex-end', marginTop: '0px' }}>
            <button
              type="button"
              onClick={handleLogout}
              className="modal-btn-primary"
              style={{ background: 'var(--color-error)', color: 'var(--color-on-error)', width: '100%' }}
            >
              Sign Out
            </button>
          </div>
        </div>
      </Modal>
    </>
  )
}
