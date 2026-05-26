import { useState } from 'react'
import { Outlet, useNavigate } from 'react-router-dom'
import CreateGroupModal from '../groups/CreateGroupModal'
import JoinGroupModal from '../groups/JoinGroupModal'
import Sidebar from './Sidebar'
import TopBar from './TopBar'
import BottomNav from './BottomNav'

export default function AppLayout() {
  const navigate = useNavigate()
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [showCreate, setShowCreate] = useState(false)
  const [showJoin, setShowJoin] = useState(false)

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
    </div>
  )
}
