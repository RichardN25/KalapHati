import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import { useGroups } from '../../context/GroupsContext'
import { useBills } from '../../context/BillsContext'
import { formatPHP, truncate } from '../../lib/constants'
import { supabase } from '../../lib/supabase'
import CreateGroupModal from '../../components/groups/CreateGroupModal'
import JoinGroupModal from '../../components/groups/JoinGroupModal'
import OnboardingTour from '../../components/ui/OnboardingTour'


export default function DashboardPage() {
  const { user } = useAuth()
  const { groups, loading: groupsLoading, fetchGroups, joinGroup, favorites } = useGroups()
  const { bills, userBalances, fetchUserBills, fetchUserBalances } = useBills()
  const navigate = useNavigate()

  const [showCreate, setShowCreate] = useState(false)
  const [showJoin, setShowJoin] = useState(false)
  const [showNavTour, setShowNavTour] = useState(false)

  useEffect(() => {
    if (groupsLoading || !user?.id) return

    const groupsViewed = localStorage.getItem(`kh_groups_viewed_${user.id}`)
    if (!groupsViewed) {
      const timer = setTimeout(() => {
        setShowNavTour(true)
      }, 1000)
      return () => clearTimeout(timer)
    }
  }, [groupsLoading, user])

  const isMobileOrTablet = window.innerWidth < 1024
  const navTourSteps = [
    {
      targetSelector: isMobileOrTablet ? '#tour-bottom-nav-dashboard' : '#tour-nav-dashboard',
      title: 'Dashboard 📊',
      content: 'Your command center. View your overall balance summaries and check recent group activity feeds.'
    },
    {
      targetSelector: isMobileOrTablet ? '#tour-bottom-nav-groups' : '#tour-nav-groups',
      title: 'Explore Groups 👥',
      content: 'All shared expenses, transactions, and settlement actions live within Groups. You must create or join a group to start splitting bills!'
    },
    {
      targetSelector: isMobileOrTablet ? '#tour-bottom-nav-bills' : '#tour-nav-bills',
      title: 'Bills & History 🧾',
      content: 'View your personal expense history across all groups. Track and review past transactions.'
    }
  ]


  // Handle auto-joining group if there's a pending invite code in sessionStorage
  useEffect(() => {
    if (!user?.id) return

    const pendingCode = sessionStorage.getItem('pending_join_code')
    if (pendingCode) {
      sessionStorage.removeItem('pending_join_code')
      async function autoJoin() {
        try {
          const group = await joinGroup(pendingCode)
          navigate(`/groups/${group.id}`, { replace: true })
        } catch (err) {
          console.error('Failed to auto-join pending group:', err)
        }
      }
      autoJoin()
    }
  }, [user, joinGroup, navigate])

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
      .channel(`dashboard-realtime-${user.id}`)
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

  const totalExpenses = bills.reduce((sum, bill) => sum + bill.total_amount, 0)
  const netBalance = userBalances.youAreOwed - userBalances.youOwe

  let balanceLabel = 'Balanced Position'
  let balanceValue = formatPHP(Math.abs(netBalance))
  let balanceSub = 'No one owes anyone right now'
  let balanceTone = 'neutral'

  if (netBalance > 0) {
    balanceLabel = 'Owed To You'
    balanceSub = 'Net across all groups'
    balanceTone = 'accent'
  } else if (netBalance < 0) {
    balanceLabel = 'You Owe'
    balanceSub = 'Net across all groups'
  }

  const summaryCards = [
    {
      label: 'Total Expenses',
      icon: 'payments',
      value: formatPHP(totalExpenses),
      subtitle: bills.length === 1 ? '1 bill logged' : `${bills.length} bills logged`,
      tone: 'neutral',
    },
    {
      label: 'Active Groups',
      icon: 'groups',
      value: String(groups.length),
      subtitle: groups.length
        ? `${groups.length} active circle${groups.length > 1 ? 's' : ''}`
        : 'Create or join your first group',
      tone: 'neutral',
    },
    {
      label: 'Logged Bills',
      icon: 'receipt_long',
      value: String(bills.length),
      subtitle: bills.length === 0 ? 'Nothing added yet' : 'Across all joined groups',
      tone: 'neutral',
    },
    {
      label: balanceLabel,
      icon: 'account_balance_wallet',
      value: balanceValue,
      subtitle: balanceSub,
      tone: balanceTone,
    },
  ]
  const favGroups = groups
    .filter((g) => favorites?.includes(g.id))
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }))

  const displayedFavGroups = favGroups.slice(0, 3)
  const missingFavCount = 3 - displayedFavGroups.length

  const displayedBills = bills.slice(0, 3)
  const missingBillsCount = 3 - displayedBills.length

  return (
    <div className="db-page animate-fade-in">

      {/* ── Row 1: Hero + Snapshot ── */}
      <div className="db-hero-row">
        {/* Welcome card */}
        <div className="db-card db-welcome-card">
          <p className="db-eyebrow">Welcome back</p>
          <h2 className="db-welcome-heading">Hey, {user?.username || 'there'}.</h2>
          <p className="db-welcome-sub">
            Keep tabs on your circles, recent expenses, and whether you are owed or need to settle up.
          </p>
        </div>

        {/* Quick Snapshot */}
        <div className="db-card db-snapshot-card">
          <div className="db-snapshot-header">
            <p className="db-eyebrow">Quick Snapshot</p>
            <span className="material-symbols-outlined db-snapshot-icon">insights</span>
          </div>
          <div className="db-snapshot-rows">
            <div className="db-snapshot-row db-snapshot-row--owe">
              <p className="db-snapshot-label">You Owe</p>
              <p className="db-snapshot-value">{formatPHP(userBalances.youOwe)}</p>
            </div>
            <div className="db-snapshot-row db-snapshot-row--owed">
              <p className="db-snapshot-label">Owed To You</p>
              <p className="db-snapshot-value">{formatPHP(userBalances.youAreOwed)}</p>
            </div>
          </div>
        </div>
      </div>

      {/* ── Row 2: 4 Summary Cards ── */}
      <div className="db-stats-grid">
        {summaryCards.map((card, index) => (
          <div
            key={card.label}
            className="db-card db-stat-card animate-slide-up"
            style={{ animationDelay: `${index * 80}ms` }}
          >
            <div className="db-stat-top">
              <span className="db-stat-label">{card.label}</span>
              <span className={`material-symbols-outlined db-stat-icon${card.tone === 'accent' ? ' db-stat-icon--accent' : ''}`}>
                {card.icon}
              </span>
            </div>
            <div className="db-stat-bottom">
              <h3 className={`db-stat-value${card.tone === 'accent' ? ' db-stat-value--accent' : ''}`}>
                {card.value}
              </h3>
              <p className="db-stat-sub">{card.subtitle}</p>
            </div>
          </div>
        ))}
      </div>

      {/* ── Row 3: Favorite Groups + Recent Activity ── */}
      <div className="db-bottom-row">
        {/* Favorite Groups */}
        <div className="db-card db-groups-card">
          <div className="db-section-header">
            <h4 className="db-section-title">Favorite Groups</h4>
            {groups.length > 0 && (
              <button onClick={() => navigate('/groups')} className="db-see-all">See All</button>
            )}
          </div>

          {groupsLoading ? (
            <div className="db-loading">
              <div className="db-spinner" />
            </div>
          ) : (
            <div className="db-group-list">
              {displayedFavGroups.map((group) => (
                <button
                  key={group.id}
                  onClick={() => navigate(`/groups/${group.id}`)}
                  className="db-group-item"
                >
                  <div
                    className="db-group-avatar"
                    style={{ backgroundColor: (group.iconColor || '#ff5f00') + '22' }}
                  >
                    <span
                      className="material-symbols-outlined"
                      style={{ color: group.iconColor || '#ff5f00', fontSize: '20px' }}
                    >
                      {group.icon || 'group'}
                    </span>
                  </div>
                  <div className="db-group-info">
                    <p className="db-group-name">{truncate(group.name, 28)}</p>
                    <p className="db-group-bills">
                      {bills.filter((bill) => bill.group_id === group.id).length} bills
                    </p>
                  </div>
                  <span className="material-symbols-outlined db-group-chevron">chevron_right</span>
                </button>
              ))}

              {/* Render placeholders if less than 3 */}
              {Array.from({ length: missingFavCount }).map((_, i) => {
                const isFirst = i === 0 && displayedFavGroups.length === 0
                return (
                  <div
                    key={`fav-placeholder-${i}`}
                    className="db-group-item placeholder"
                    style={{
                      opacity: 0.35,
                      cursor: 'default',
                      pointerEvents: 'none',
                      borderTop: i === 0 && displayedFavGroups.length === 0 ? 'none' : '1px solid var(--color-surface-container)',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '14px',
                      width: '100%',
                      boxSizing: 'border-box'
                    }}
                  >
                    <div
                      className="db-group-avatar"
                      style={{
                        backgroundColor: 'var(--color-surface-container)',
                        border: '1px dashed var(--color-outline-variant)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center'
                      }}
                    >
                      <span className="material-symbols-outlined" style={{ color: 'var(--color-secondary)', fontSize: '20px' }}>
                        favorite_border
                      </span>
                    </div>
                    <div className="db-group-info" style={{ flex: 1 }}>
                      {isFirst ? (
                        <>
                          <p className="db-group-name" style={{ color: 'var(--color-secondary)', fontSize: '13px', fontWeight: 500, margin: 0 }}>
                            No favorite groups yet
                          </p>
                          <p className="db-group-bills" style={{ fontSize: '11px', color: 'var(--color-secondary)', margin: '2px 0 0' }}>
                            Mark a group as favorite to see it here
                          </p>
                        </>
                      ) : (
                        <>
                          <div style={{ width: '80px', height: '12px', backgroundColor: 'var(--color-surface-container)', borderRadius: '4px', marginBottom: '6px' }} />
                          <div style={{ width: '40px', height: '10px', backgroundColor: 'var(--color-surface-container)', borderRadius: '4px' }} />
                        </>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>

        {/* Recent Activity */}
        <div className="db-card db-activity-card">
          <div className="db-section-header">
            <h4 className="db-section-title">Recent Expenses</h4>
            {bills.length > 0 && (
              <button onClick={() => navigate('/bills')} className="db-see-all">See All</button>
            )}
          </div>

          <div className="db-activity-list">
            {displayedBills.map((bill) => {
              const dateStr = new Date(bill.created_at).toLocaleDateString('en-US', {
                month: 'short',
                day: 'numeric',
              })
              return (
                <div
                  key={bill.id}
                  onClick={() => navigate(`/groups/${bill.group_id}`)}
                  className="db-activity-item"
                >
                  <div className="db-activity-left">
                    <div className="db-activity-icon-wrap">
                      <span className="material-symbols-outlined db-activity-icon">receipt_long</span>
                    </div>
                    <div>
                      <h4 className="db-activity-title">{bill.title}</h4>
                      <p className="db-activity-meta">{dateStr} · {bill.group_name}</p>
                    </div>
                  </div>
                  <div className="db-activity-right-wrap">
                    <div className="db-activity-right">
                      <span className="db-activity-amount">{formatPHP(bill.total_amount)}</span>
                      <span className="db-activity-payer">
                        Paid by {bill.paid_by === user?.id ? 'You' : bill.payer_name}
                      </span>
                    </div>
                    <span className="material-symbols-outlined db-activity-chevron">chevron_right</span>
                  </div>
                </div>
              )
            })}

            {/* Render placeholders if less than 3 */}
            {Array.from({ length: missingBillsCount }).map((_, i) => {
              const isFirst = i === 0 && displayedBills.length === 0
              return (
                <div
                  key={`bill-placeholder-${i}`}
                  className="db-activity-item placeholder"
                  style={{
                    opacity: 0.35,
                    cursor: 'default',
                    pointerEvents: 'none',
                    borderTop: i === 0 && displayedBills.length === 0 ? 'none' : '1px solid var(--color-surface-container)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    width: '100%',
                    boxSizing: 'border-box'
                  }}
                >
                  <div className="db-activity-left" style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                    <div
                      className="db-activity-icon-wrap"
                      style={{
                        backgroundColor: 'var(--color-surface-container)',
                        border: '1px dashed var(--color-outline-variant)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center'
                      }}
                    >
                      <span className="material-symbols-outlined" style={{ color: 'var(--color-secondary)', fontSize: '20px' }}>
                        receipt_long
                      </span>
                    </div>
                    <div>
                      {isFirst ? (
                        <>
                          <h4 className="db-activity-title" style={{ color: 'var(--color-secondary)', fontSize: '13px', fontWeight: 500, margin: 0 }}>
                            No recent activity
                          </h4>
                          <p className="db-activity-meta" style={{ fontSize: '11px', color: 'var(--color-secondary)', margin: '2px 0 0', textTransform: 'none', letterSpacing: 'normal' }}>
                            Your group expenses will appear here
                          </p>
                        </>
                      ) : (
                        <>
                          <div style={{ width: '100px', height: '12px', backgroundColor: 'var(--color-surface-container)', borderRadius: '4px', marginBottom: '6px' }} />
                          <div style={{ width: '60px', height: '10px', backgroundColor: 'var(--color-surface-container)', borderRadius: '4px' }} />
                        </>
                      )}
                    </div>
                  </div>
                  <div className="db-activity-right-wrap" style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                    <div className="db-activity-right" style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end' }}>
                      {!isFirst && (
                        <>
                          <div style={{ width: '50px', height: '12px', backgroundColor: 'var(--color-surface-container)', borderRadius: '4px', marginBottom: '6px' }} />
                          <div style={{ width: '40px', height: '10px', backgroundColor: 'var(--color-surface-container)', borderRadius: '4px' }} />
                        </>
                      )}
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      </div>

      <CreateGroupModal
        isOpen={showCreate}
        onClose={() => setShowCreate(false)}
        onSuccess={(group) => navigate(`/groups/${group.id}`)}
      />
      <JoinGroupModal
        isOpen={showJoin}
        onClose={() => setShowJoin(false)}
        onSuccess={(group) => navigate(`/groups/${group.id}`)}
      />

      {showNavTour && (
        <OnboardingTour
          steps={navTourSteps}
          onComplete={() => {
            if (user?.id) {
              localStorage.setItem(`kh_groups_viewed_${user.id}`, 'true')
            }
            setShowNavTour(false)
          }}
          onSkip={() => {
            if (user?.id) {
              localStorage.setItem(`kh_groups_viewed_${user.id}`, 'true')
            }
            setShowNavTour(false)
          }}
        />
      )}
    </div>
  )
}
