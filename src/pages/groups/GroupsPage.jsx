import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useGroups } from '../../context/GroupsContext'
import { useAuth } from '../../context/AuthContext'
import { useBills } from '../../context/BillsContext'
import { formatPHP, truncate } from '../../lib/constants'
import { supabase } from '../../lib/supabase'
import CreateGroupModal from '../../components/groups/CreateGroupModal'
import JoinGroupModal from '../../components/groups/JoinGroupModal'
import OnboardingTour from '../../components/ui/OnboardingTour'


export default function GroupsPage() {
  const { user } = useAuth()
  const { groups, loading, fetchGroups, favorites } = useGroups()
  const { bills, userBalances, fetchUserBills, fetchUserBalances } = useBills()
  const navigate = useNavigate()

  const [showCreate, setShowCreate] = useState(false)
  const [showJoin, setShowJoin] = useState(false)
  const [showTour, setShowTour] = useState(false)

  useEffect(() => {
    if (!user?.id) return

    const tourCompleted = localStorage.getItem(`kh_groups_tour_completed_${user.id}`)
    if (!tourCompleted) {
      const timer = setTimeout(() => {
        setShowTour(true)
      }, 1000)
      return () => clearTimeout(timer)
    }
  }, [user])

  useEffect(() => {
    if (user?.id) {
      localStorage.setItem(`kh_groups_viewed_${user.id}`, 'true')
    }
  }, [user])

  const tourSteps = [
    {
      targetSelector: '#tour-group-actions',
      title: 'Create or Join a Group 👥',
      content: 'To start splitting bills or logging transactions, you first need to create a group or join one with an invite code!'
    }
  ]


  useEffect(() => {
    fetchGroups()
    if (user?.id) {
      fetchUserBills(user.id)
      fetchUserBalances(user.id)
    }
  }, [fetchGroups, fetchUserBills, fetchUserBalances, user])

  // Listen to Supabase Realtime events to sync database in real-time
  useEffect(() => {
    if (!user?.id) return

    const channel = supabase
      .channel(`groups-realtime-${user.id}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public' },
        () => {
          fetchGroups()
          fetchUserBills(user.id)
          fetchUserBalances(user.id)
        }
      )
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  }, [fetchGroups, fetchUserBills, fetchUserBalances, user])

  function handleGroupCreated(group) {
    navigate(`/groups/${group.id}`)
  }

  function handleGroupJoined(group) {
    navigate(`/groups/${group.id}`)
  }

  const sortedGroups = [...groups].sort((a, b) => {
    const isAFav = favorites?.includes(a.id) || false
    const isBFav = favorites?.includes(b.id) || false

    if (isAFav && !isBFav) return -1
    if (!isAFav && isBFav) return 1

    return a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })
  })

  return (
    <div className="grp-page animate-fade-in">

      {/* ── Header card ── */}
      <div className="db-card grp-header-card">
        <div className="grp-header-inner">
          <div>
            <p className="db-eyebrow">Collaboration hub</p>
            <h2 className="grp-title">Groups &amp; People</h2>
            <p className="grp-subtitle">
              Build your expense circles for barkada dinners, house bills, and trips.
              Invite people quickly, then keep every shared cost tied to the right group.
            </p>
          </div>
        </div>
      </div>

      {/* ── 3 stat cards ── */}
      <div className="grp-stats-grid">
        {/* Active Groups */}
        <div className="db-card grp-stat-card animate-slide-up" style={{ animationDelay: '0ms' }}>
          <div className="db-stat-top">
            <span className="db-stat-label">Active Groups</span>
            <span className="material-symbols-outlined db-stat-icon">groups</span>
          </div>
          <div className="db-stat-bottom">
            <h3 className="db-stat-value">{groups.length}</h3>
          </div>
        </div>

        {/* Total Owed To You */}
        <div className="db-card grp-stat-card animate-slide-up" style={{ animationDelay: '70ms' }}>
          <div className="db-stat-top">
            <span className="db-stat-label">Total Owed To You</span>
            <span className="material-symbols-outlined db-stat-icon db-stat-icon--accent">payments</span>
          </div>
          <div className="db-stat-bottom">
            <h3 className="db-stat-value db-stat-value--accent">
              {formatPHP(userBalances.youAreOwed)}
            </h3>
            <p className="db-stat-sub">Across all groups</p>
          </div>
        </div>

        {/* Total You Owe */}
        <div className="db-card grp-stat-card animate-slide-up" style={{ animationDelay: '140ms' }}>
          <div className="db-stat-top">
            <span className="db-stat-label">Total You Owe</span>
            <span className="material-symbols-outlined db-stat-icon">account_balance_wallet</span>
          </div>
          <div className="db-stat-bottom">
            <h3 className="db-stat-value">{formatPHP(userBalances.youOwe)}</h3>
            <p className="db-stat-sub">Net across all groups</p>
          </div>
        </div>
      </div>

      {/* ── My Groups card ── */}
      <div className="db-card grp-list-card">
        <div className="grp-list-header">
          <div>
            <h3 className="db-section-title">My Groups</h3>
            <p className="grp-list-subtitle">
              {groups.length === 0
                ? 'No groups yet'
                : `${groups.length} group${groups.length > 1 ? 's' : ''} linked to @${user?.username || 'you'}`}
            </p>
          </div>
          <div className="flex items-center gap-3" id="tour-group-actions">
            <button onClick={() => setShowJoin(true)} className="db-btn-outline grp-new-btn flex items-center gap-1.5" style={{ background: '#fff' }}>
              <span className="material-symbols-outlined" style={{ fontSize: '18px' }}>link</span>
              <span className="hidden sm:inline">Join via Code</span>
              <span className="inline sm:hidden">Join</span>
            </button>
            <button onClick={() => setShowCreate(true)} className="db-btn-primary grp-new-btn flex items-center gap-1.5">
              <span className="material-symbols-outlined" style={{ fontSize: '18px' }}>add</span>
              <span className="hidden sm:inline">Create Group</span>
              <span className="inline sm:hidden">Create</span>
            </button>
          </div>
        </div>

        {loading ? (
          <div className="db-loading"><div className="db-spinner" /></div>
        ) : groups.length === 0 ? (
          <div className="db-empty-state">
            <div className="db-empty-icon-wrap">
              <span className="material-symbols-outlined db-empty-icon">group_add</span>
            </div>
            <h5 className="db-empty-heading">No groups yet</h5>
            <p className="db-empty-sub">
              Create a group for roommates, family, or a trip, or join an existing one with an invite code. Your shared bills will stay organised per circle.
            </p>
          </div>
        ) : (
          <div className="grp-list-body">
            {sortedGroups.map((group, index) => (
              <GroupRow
                key={group.id}
                group={group}
                bills={bills}
                currentUserId={user?.id}
                index={index}
                isFav={favorites?.includes(group.id)}
                onClick={() => navigate(`/groups/${group.id}`)}
              />
            ))}
          </div>
        )}
      </div>

      <CreateGroupModal
        isOpen={showCreate}
        onClose={() => setShowCreate(false)}
        onSuccess={handleGroupCreated}
      />
      <JoinGroupModal
        isOpen={showJoin}
        onClose={() => setShowJoin(false)}
        onSuccess={handleGroupJoined}
      />

      {showTour && (
        <OnboardingTour
          steps={tourSteps}
          onComplete={() => {
            if (user?.id) {
              localStorage.setItem(`kh_groups_tour_completed_${user.id}`, 'true')
            }
            setShowTour(false)
          }}
          onSkip={() => {
            if (user?.id) {
              localStorage.setItem(`kh_groups_tour_completed_${user.id}`, 'true')
            }
            setShowTour(false)
          }}
        />
      )}
    </div>
  )
}

function getGroupUserBalance(groupId, bills, currentUserId) {
  if (!currentUserId) return 0
  const groupBills = bills.filter(b => b.group_id === groupId)
  let netBalance = 0
  
  groupBills.forEach((bill) => {
    const payer = bill.paid_by
    const billItems = bill.items || []
    const settlements = bill.settlements || []
    
    const shares = {}
    billItems.forEach((item) => {
      const splitCount = item.assigned_to?.length || 0
      if (splitCount > 0) {
        const splitAmount = item.price / splitCount
        item.assigned_to.forEach((uid) => {
          shares[uid] = (shares[uid] || 0) + splitAmount
        })
      }
    })
    
    Object.entries(shares).forEach(([debtor, amount]) => {
      if (debtor === payer) return
      
      const isSettled = settlements.some(
        (s) => s.user_id === debtor && s.is_settled
      )
      
      if (!isSettled) {
        if (debtor === currentUserId) {
          netBalance -= amount
        }
        if (payer === currentUserId) {
          netBalance += amount
        }
      }
    })
  })
  
  return netBalance
}

function GroupRow({ group, bills, currentUserId, index, onClick, isFav }) {
  const isOwner = group.owner_id === currentUserId
  const billCount = bills.filter((b) => b.group_id === group.id).length
  const netBalance = getGroupUserBalance(group.id, bills, currentUserId)

  let balanceText = formatPHP(0)
  let balanceColor = 'var(--color-secondary)'

  if (netBalance > 0) {
    balanceText = `+${formatPHP(netBalance)}`
    balanceColor = 'var(--color-success)'
  } else if (netBalance < 0) {
    balanceText = `-${formatPHP(Math.abs(netBalance))}`
    balanceColor = 'var(--color-error)'
  }

  return (
    <button
      onClick={onClick}
      className="grp-row animate-slide-up"
      style={{ animationDelay: `${index * 50}ms` }}
    >
      {/* Icon */}
      <div
        className="grp-row-avatar"
        style={{ backgroundColor: (group.iconColor || '#ff5f00') + '22' }}
      >
        <span
          className="material-symbols-outlined"
          style={{ color: group.iconColor || '#ff5f00', fontSize: '22px' }}
        >
          {group.icon || 'group'}
        </span>
      </div>

      {/* Info */}
      <div className="grp-row-info">
        <div className="grp-row-name-row" style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          {isFav && (
            <span
              className="material-symbols-outlined"
              style={{
                fontSize: '16px',
                fontVariationSettings: "'FILL' 1",
                color: 'rgb(240, 17, 139)',
                flexShrink: 0
              }}
            >
              favorite
            </span>
          )}
          <span className="grp-row-name">{truncate(group.name, 28)}</span>
          {isOwner && <span className="grp-row-badge">Owner</span>}
          {group.pin && (
            <span className="material-symbols-outlined grp-row-lock" title="PIN protected">lock</span>
          )}
        </div>
        <p className="grp-row-code">
          Code&nbsp;<span className="grp-row-code-val">{group.code}</span>
        </p>
      </div>

      {/* Stats */}
      <div className="grp-row-meta">
        <div className="grp-row-meta-item">
          <span className="grp-row-meta-label">Bills</span>
          <span className="grp-row-meta-val">{billCount} logged</span>
        </div>
        <div className="grp-row-meta-item">
          <span className="grp-row-meta-label">Balance</span>
          <span className="grp-row-meta-val" style={{ color: balanceColor, fontWeight: netBalance !== 0 ? 600 : 'normal' }}>
            {balanceText}
          </span>
        </div>
      </div>

      <span className="material-symbols-outlined grp-row-chevron">chevron_right</span>
    </button>
  )
}
