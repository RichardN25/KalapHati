import { useState, useEffect } from 'react'
import { Outlet, useNavigate, useLocation } from 'react-router-dom'
import CreateGroupModal from '../groups/CreateGroupModal'
import JoinGroupModal from '../groups/JoinGroupModal'
import LogExpenseModal from '../bills/LogExpenseModal'
import Sidebar from './Sidebar'
import TopBar from './TopBar'
import BottomNav from './BottomNav'
import { useGroups } from '../../context/GroupsContext'

export default function AppLayout() {
  const navigate = useNavigate()
  const location = useLocation()
  const { groups } = useGroups()

  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [showCreate, setShowCreate] = useState(false)
  const [showJoin, setShowJoin] = useState(false)

  // Floating Log Expense and Toast states
  const [showLogExpense, setShowLogExpense] = useState(false)
  const [toastMessage, setToastMessage] = useState('')
  const [showToast, setShowToast] = useState(false)

  // Extract active group ID from URL path (e.g. /groups/grp_xxx)
  const match = location.pathname.match(/\/groups\/([^/]+)/)
  const currentGroupId = match ? match[1] : null
  const activeGroup = groups.find(g => g.id === currentGroupId) || null

  const handleFloatingClick = () => {
    if (!groups || groups.length === 0) {
      setToastMessage('Create a group first before logging an expense!')
      setShowToast(true)
      return
    }
    setShowLogExpense(true)
  }

  // Toast Auto-Dismiss
  useEffect(() => {
    if (showToast) {
      const timer = setTimeout(() => {
        setShowToast(false)
      }, 3000)
      return () => clearTimeout(timer)
    }
  }, [showToast])

  return (
    <div className="min-h-screen bg-background">
      <Sidebar
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        onCreateGroup={() => setShowCreate(true)}
      />
      <TopBar
        onMenuToggle={() => setSidebarOpen((prev) => !prev)}
      />

      <main className="app-shell-main">
        <div className="app-shell-inner">
          <Outlet />
        </div>
      </main>

      {/* Mobile bottom navigation */}
      <BottomNav />

      {/* Floating Action Button (FAB) */}
      {!showLogExpense && !currentGroupId && (
        <button 
          onClick={handleFloatingClick}
          className="floating-log-btn"
          aria-label="Log new expense"
        >
          <span className="material-symbols-outlined floating-log-icon">receipt_long</span>
          <span className="floating-log-label">Log Expense</span>
        </button>
      )}

      {/* Custom sliding glassmorphic Toast notification */}
      {showToast && (
        <div className="kh-toast" role="alert">
          <span className="material-symbols-outlined kh-toast-icon">warning</span>
          <span className="kh-toast-message">{toastMessage}</span>
        </div>
      )}

      <CreateGroupModal
        isOpen={showCreate}
        onClose={() => setShowCreate(false)}
        onSuccess={(group) => {
          setShowCreate(false)
          navigate(`/groups/${group.id}`)
        }}
      />
      <JoinGroupModal
        isOpen={showJoin}
        onClose={() => setShowJoin(false)}
        onSuccess={(group) => {
          setShowJoin(false)
          navigate(`/groups/${group.id}`)
        }}
      />
      
      <LogExpenseModal
        isOpen={showLogExpense}
        onClose={() => setShowLogExpense(false)}
        group={activeGroup}
      />
    </div>
  )
}
