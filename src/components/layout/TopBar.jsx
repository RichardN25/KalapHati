import { useState, useEffect, useRef, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import { getGroupsByUserId, getBillsByUserId } from '../../lib/supabase'
import Modal from '../ui/Modal'

export default function TopBar({ onMenuToggle }) {
  const { logout, user } = useAuth()
  const navigate = useNavigate()
  const [searchQuery, setSearchQuery] = useState('')
  const [groups, setGroups] = useState([])
  const [bills, setBills] = useState([])
  const [isOpen, setIsOpen] = useState(false)
  const [showSignOutConfirm, setShowSignOutConfirm] = useState(false)
  const containerRef = useRef(null)

  const loadData = useCallback(async () => {
    if (user?.id) {
      const [groupsRes, billsRes] = await Promise.all([
        getGroupsByUserId(user.id),
        getBillsByUserId(user.id)
      ])
      if (groupsRes.data) setGroups(groupsRes.data)
      if (billsRes.data) setBills(billsRes.data)
    }
  }, [user])

  useEffect(() => {
    /* eslint-disable-next-line react-hooks/set-state-in-effect */
    loadData()
  }, [loadData])

  useEffect(() => {
    function handleClickOutside(event) {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setIsOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  function handleLogout() {
    logout()
    navigate('/login')
  }

  const trimmedQuery = searchQuery.trim().toLowerCase()

  const filteredGroups = trimmedQuery === ''
    ? []
    : groups.filter(g => g.name.toLowerCase().includes(trimmedQuery))

  const filteredBills = trimmedQuery === ''
    ? []
    : bills.filter(b => b.title.toLowerCase().includes(trimmedQuery))

  const results = [
    ...filteredGroups.map(g => ({ ...g, type: 'group' })),
    ...filteredBills.map(b => ({ ...b, type: 'bill' }))
  ]

  const showDropdown = isOpen && searchQuery.trim() !== ''

  function handleResultClick(result) {
    setSearchQuery('')
    setIsOpen(false)
    if (result.type === 'group') {
      navigate(`/groups/${result.id}`)
    } else {
      navigate(`/groups/${result.group_id}`)
    }
  }

  return (
    <header className="app-topbar">
      {/* Mobile hamburger — hidden since we use bottom nav */}
      <button
        onClick={onMenuToggle}
        className="topbar-menu-btn"
        aria-label="Toggle menu"
      >
        <span className="material-symbols-outlined">menu</span>
      </button>

      {/* Search bar — expands to fill */}
      <div className="topbar-search" ref={containerRef}>
        <span className="material-symbols-outlined topbar-search__icon">search</span>
        <input
          type="text"
          placeholder="Jollibee, Squad Group, etc."
          className="topbar-search__input"
          value={searchQuery}
          onChange={(e) => {
            setSearchQuery(e.target.value)
            setIsOpen(true)
          }}
          onFocus={() => {
            loadData()
            setIsOpen(true)
          }}
        />

        {/* Search results dropdown */}
        {showDropdown && (
          <div className="topbar-search-results">
            {results.length === 0 ? (
              <div className="topbar-search-empty">
                No matching groups or bills
              </div>
            ) : (
              results.map((result) => (
                <button
                  key={result.id}
                  onClick={() => handleResultClick(result)}
                  className="topbar-search-item"
                >
                  <div className="topbar-search-item__left">
                    <span className="material-symbols-outlined topbar-search-item__icon">
                      {result.type === 'group' ? (result.icon || 'groups') : 'receipt_long'}
                    </span>
                    <span className="topbar-search-item__name">
                      {result.type === 'group' ? result.name : result.title}
                    </span>
                  </div>
                  <div className="topbar-search-item__right">
                    <span className={`topbar-search-badge topbar-search-badge--${result.type}`}>
                      {result.type}
                    </span>
                  </div>
                </button>
              ))
            )}
          </div>
        )}
      </div>

      {/* Sign Out — visible on mobile top-right */}
      <button onClick={() => setShowSignOutConfirm(true)} className="topbar-signout-btn" aria-label="Sign out">
        <span className="material-symbols-outlined">logout</span>
        <span className="topbar-signout-label">Sign Out</span>
      </button>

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
    </header>
  )
}
