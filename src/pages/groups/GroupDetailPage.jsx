import { useEffect, useState, useCallback } from 'react'
import { useParams, useNavigate, Link } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import { useGroups } from '../../context/GroupsContext'
import { formatPHP, getInitials, GROUP_ICONS, truncate } from '../../lib/constants'
import * as db from '../../lib/supabase'
import ShareGroupModal from '../../components/groups/ShareGroupModal'
import { useBills } from '../../context/BillsContext'
import LogExpenseModal from '../../components/bills/LogExpenseModal'
import TransactionDetailModal from '../../components/bills/TransactionDetailModal'
import Modal from '../../components/ui/Modal'

/**
 * GroupDetailPage — matches Stitch "group_details_full_width_activity_extended_nav" screen.
 *
 * Shows:
 * - Breadcrumb + group header (name, member count, action buttons)
 * - 3 summary cards: Total Spending, You are owed, Bill count
 * - Member Balances section with member chips + debt cards
 * - Recent Activity table (bills — empty in Phase 2, populated in Phase 3)
 */
function getPaginationRange(currentPage, totalPages) {
  const current = currentPage
  const last = totalPages
  const delta = 1
  const left = current - delta
  const right = current + delta + 1
  const range = []
  const rangeWithDots = []
  let l

  for (let i = 1; i <= last; i++) {
    if (i === 1 || i === last || (i >= left && i < right)) {
      range.push(i)
    }
  }

  for (let i of range) {
    if (l) {
      if (i - l === 2) {
        rangeWithDots.push(l + 1)
      } else if (i - l > 2) {
        rangeWithDots.push('...')
      }
    }
    rangeWithDots.push(i)
    l = i
  }

  return rangeWithDots
}

export default function GroupDetailPage() {
  const { groupId } = useParams()
  const { user } = useAuth()
  const { groups, removeMember, deleteGroup, leaveGroup, favorites, toggleFavorite } = useGroups()
  const isFav = favorites?.includes(groupId)
  const { bills, groupBalances, fetchBills, fetchGroupBalances } = useBills()
  const navigate = useNavigate()

  const [group, setGroup] = useState(null)
  const [members, setMembers] = useState([])
  const [loading, setLoading] = useState(true)
  const [showShare, setShowShare] = useState(false)
  const [removingId, setRemovingId] = useState(null)
  const [showLogExpense, setShowLogExpense] = useState(false)
  const [selectedBill, setSelectedBill] = useState(null)
  const [billToEdit, setBillToEdit] = useState(null)
  const [activityPage, setActivityPage] = useState(1)

  // New member states
  const [selectedMemberId, setSelectedMemberId] = useState(null)
  const [showAddPerson, setShowAddPerson] = useState(false)
  const [showRemoveConfirm, setShowRemoveConfirm] = useState(false)
  const [newPersonName, setNewPersonName] = useState('')
  const [operatingPerson, setOperatingPerson] = useState(false)

  // New layout states
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false)
  const [showLeaveConfirm, setShowLeaveConfirm] = useState(false)
  const [showEditGroup, setShowEditGroup] = useState(false)
  const [showPin, setShowPin] = useState(false)
  const [showRemovedModal, setShowRemovedModal] = useState(false)

  // Edit group form states
  const [editForm, setEditForm] = useState({ name: '', pin: '', icon: '', iconColor: '' })
  const [savingEdit, setSavingEdit] = useState(false)
  const [heartAnimating, setHeartAnimating] = useState(false)

  const isOwner = group?.owner_id === user?.id

  // Load group + members
  const loadData = useCallback(async (showLoadingSpinner = false) => {
    if (showLoadingSpinner) setLoading(true)
    try {
      const { data: groupData, error } = await db.getGroupById(groupId)
      if (error || !groupData) {
        navigate('/groups', { replace: true })
        return
      }
      setGroup(groupData)

      const { data: memberData } = await db.getGroupMembers(groupId)
      const memberList = memberData || []
      setMembers(memberList)

      if (user?.id) {
        const isStillMember = memberList.some((m) => m.user_id === user.id)
        if (!isStillMember) {
          setShowRemovedModal(true)
        }
      }

      await fetchBills(groupId)
      await fetchGroupBalances(groupId)
    } finally {
      if (showLoadingSpinner) setLoading(false)
    }
  }, [groupId, navigate, fetchBills, fetchGroupBalances, user])

  // Load group + members on mount/groupId change
  useEffect(() => {
    loadData(true)
  }, [loadData])

  // Listen to Supabase Realtime events to sync database in real-time
  useEffect(() => {
    if (!groupId) return

    const channel = db.supabase
      .channel(`group-detail-realtime-${groupId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public' },
        () => {
          loadData(false) // reload silently without showing full-screen loading spinner
        }
      )
      .subscribe()

    return () => {
      db.supabase.removeChannel(channel)
    }
  }, [groupId, loadData])

  // Sync group name if updated in context
  useEffect(() => {
    const updated = groups.find((g) => g.id === groupId)
    if (updated) setGroup(updated)
  }, [groups, groupId])

  async function handleAddPerson(e) {
    if (e) e.preventDefault()
    if (!newPersonName.trim()) return
    setOperatingPerson(true)
    try {
      let userId;
      const { data: existingUser } = await db.getUserByUsername(newPersonName)
      if (existingUser) {
        userId = existingUser.id
      } else {
        const { data: newUser, error: createError } = await db.createUser({ username: newPersonName })
        if (createError) throw new Error(createError.message)
        userId = newUser.id
      }

      const { error: joinError } = await db.addGroupMember({ group_id: groupId, user_id: userId })
      if (joinError) throw new Error(joinError.message)

      const { data: memberData } = await db.getGroupMembers(groupId)
      setMembers(memberData || [])
      setShowAddPerson(false)
      setNewPersonName('')
    } catch (err) {
      alert(err.message)
    } finally {
      setOperatingPerson(false)
    }
  }

  async function handleConfirmRemovePerson() {
    if (!selectedMemberId) return
    setOperatingPerson(true)
    try {
      await removeMember(groupId, selectedMemberId)
      setMembers((prev) => prev.filter((m) => m.user_id !== selectedMemberId))
      setSelectedMemberId(null)
      setShowRemoveConfirm(false)
    } catch (err) {
      alert(err.message)
    } finally {
      setOperatingPerson(false)
    }
  }

  async function handleConfirmDeleteGroup() {
    setOperatingPerson(true)
    try {
      await deleteGroup(groupId)
      navigate('/groups')
    } catch (err) {
      alert(err.message)
      setOperatingPerson(false)
    }
  }

  async function handleLeaveGroup() {
    setOperatingPerson(true)
    try {
      await leaveGroup(groupId)
      navigate('/groups')
    } catch (err) {
      alert(err.message)
      setOperatingPerson(false)
    }
  }

  function openEditModal() {
    setEditForm({
      name: group?.name || '',
      pin: group?.pin || '',
      icon: group?.icon || GROUP_ICONS[0].icon,
      iconColor: group?.iconColor || GROUP_ICONS[0].color
    })
    setShowEditGroup(true)
  }

  async function handleEditGroup(e) {
    e.preventDefault()
    if (!editForm.name.trim()) return
    setSavingEdit(true)
    try {
      const { data: updatedGroup, error } = await db.updateGroup(groupId, {
        name: editForm.name,
        pin: editForm.pin || null,
        icon: editForm.icon || 'group',
        iconColor: editForm.iconColor || '#ff5f00'
      })
      if (error) throw new Error(error.message)
      setGroup(updatedGroup)
      setShowEditGroup(false)
    } catch (err) {
      alert(err.message)
    } finally {
      setSavingEdit(false)
    }
  }

  if (loading) {
    return (
      <div className="flex justify-center items-center min-h-64">
        <div className="w-8 h-8 rounded-full border-2 border-surface-container-high border-t-primary-container animate-spin" />
      </div>
    )
  }

  if (!group) return null

  const totalSpending = bills.reduce((sum, bill) => sum + bill.total_amount, 0)
  const sortedBills = [...(bills || [])].sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())

  const itemsPerPage = 7
  const totalPages = Math.ceil(sortedBills.length / itemsPerPage)
  const safeActivityPage = Math.max(1, Math.min(activityPage, totalPages || 1))
  const paginatedBills = sortedBills.slice((safeActivityPage - 1) * itemsPerPage, safeActivityPage * itemsPerPage)

  // Balance calculations for current user
  let youAreOwed = 0
  let youOwe = 0

  groupBalances.forEach(bal => {
    if (bal.to === user?.id) youAreOwed += bal.amount
    if (bal.from === user?.id) youOwe += bal.amount
  })

  const debtors = new Set()
  const creditors = new Set()
  groupBalances.forEach(bal => {
    if (bal.to === user?.id && bal.amount > 0) {
      debtors.add(bal.from)
    }
    if (bal.from === user?.id && bal.amount > 0) {
      creditors.add(bal.to)
    }
  })
  const debtorsCount = debtors.size
  const creditorsCount = creditors.size

  const summaryCards = [
    {
      label: 'Total Group Spending',
      value: formatPHP(totalSpending),
      sub: '',
      icon: 'receipt_long',
      iconColor: 'text-primary',
    },
    {
      label: 'You Are Owed',
      value: formatPHP(youAreOwed),
      sub: debtorsCount === 0 ? 'No pending balances' : `From ${debtorsCount} ${debtorsCount === 1 ? 'person' : 'people'}`,
      icon: 'trending_up',
      iconColor: 'text-primary-container',
      valueColor: 'text-primary-container',
    },
    {
      label: 'You Owe',
      value: formatPHP(youOwe),
      sub: creditorsCount === 0 ? 'No pending debts' : `To ${creditorsCount} ${creditorsCount === 1 ? 'person' : 'people'}`,
      icon: 'trending_down',
      iconColor: 'text-error',
      valueColor: 'text-error',
    },
    {
      label: 'Total logged bills',
      value: bills.length.toString(),
      sub: '',
      icon: 'pending_actions',
      iconColor: 'text-secondary',
    },
  ]

  return (
    <div className="grp-page animate-fade-in" style={{ paddingBottom: '40px' }}>
      {/* Breadcrumb */}
      <nav className="flex items-center gap-2">
        <Link to="/groups" style={{ color: 'var(--color-secondary)', fontSize: '13px', textDecoration: 'none' }}>
          Groups
        </Link>
        <span style={{ color: 'var(--color-secondary)', opacity: 0.5 }}>›</span>
        <span style={{ color: 'var(--color-primary-container)', fontSize: '12px', fontWeight: 600, letterSpacing: '0.04em', textTransform: 'uppercase' }}>
          {group.name}
        </span>
      </nav>

      {/* Header Hero Area */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '16px', marginBottom: '12px' }}>
            <h2 style={{ fontFamily: 'var(--font-headline)', fontSize: '32px', fontWeight: 600, color: 'var(--color-on-background)', lineHeight: '1.2' }}>
              {group.name}
            </h2>
            {group.pin && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', background: 'var(--color-surface-container)', padding: '4px 12px', borderRadius: '8px' }}>
                <span style={{ fontSize: '14px', fontWeight: 600, color: 'var(--color-secondary)', letterSpacing: '0.1em', fontFamily: 'monospace' }}>
                  PIN: {showPin ? group.pin : '*'.repeat(group.pin.length)}
                </span>
                <button
                  onClick={() => setShowPin(!showPin)}
                  style={{ background: 'transparent', border: 'none', color: 'var(--color-secondary)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                >
                  <span className="material-symbols-outlined" style={{ fontSize: '18px' }}>
                    {showPin ? 'visibility_off' : 'visibility'}
                  </span>
                </button>
              </div>
            )}
            {isOwner && (
              <button
                onClick={openEditModal}
                style={{ background: 'transparent', border: 'none', color: 'var(--color-primary)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                title="Edit Group"
              >
                <span className="material-symbols-outlined" style={{ fontSize: '20px' }}>edit</span>
              </button>
            )}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            {/* Member avatars stack */}
            <div style={{ display: 'flex', alignItems: 'center' }}>
              {members.slice(0, 3).map((m, i) => (
                <div
                  key={m.user_id}
                  style={{
                    width: '32px', height: '32px', borderRadius: '50%', backgroundColor: 'var(--color-primary-container)',
                    display: 'flex', alignItems: 'center', justifyContent: 'center', border: '2px solid var(--color-background)',
                    marginLeft: i === 0 ? '0' : '-8px', position: 'relative', zIndex: 10 - i
                  }}
                  title={m.username}
                >
                  <span style={{ color: 'var(--color-on-primary)', fontSize: '11px', fontWeight: 600 }}>
                    {getInitials(m.username)}
                  </span>
                </div>
              ))}
              {members.length > 3 && (
                <div style={{
                  width: '32px', height: '32px', borderRadius: '50%', backgroundColor: 'var(--color-surface-container-high)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center', border: '2px solid var(--color-background)',
                  marginLeft: '-8px', position: 'relative', zIndex: 0
                }}>
                  <span style={{ color: 'var(--color-on-surface)', fontSize: '11px', fontWeight: 600 }}>
                    +{members.length - 3}
                  </span>
                </div>
              )}
            </div>
            <span style={{ fontSize: '14px', color: 'var(--color-secondary)', fontWeight: 500 }}>
              {members.length} Members active
            </span>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-3 w-full lg:w-auto mt-2 lg:mt-0">
          <button
            onClick={() => {
              toggleFavorite(groupId)
              setHeartAnimating(true)
            }}
            className="db-btn-outline w-full sm:w-auto justify-center"
            style={{ padding: '10px 16px', display: 'flex', alignItems: 'center', gap: '8px' }}
          >
            <span
              className={`material-symbols-outlined ${heartAnimating ? 'animate-heart-pop' : ''}`}
              onAnimationEnd={() => setHeartAnimating(false)}
              style={{
                fontSize: '18px',
                fontVariationSettings: isFav ? "'FILL' 1" : "'FILL' 0",
                color: isFav ? 'rgb(240, 17, 139)' : 'inherit',
                display: 'inline-block'
              }}
            >
              favorite
            </span>
            {isFav ? 'Favorited' : 'Favorite'}
          </button>

          <button
            onClick={() => setShowShare(true)}
            className="db-btn-outline w-full sm:w-auto justify-center"
            style={{ padding: '10px 16px', display: 'flex', alignItems: 'center', gap: '8px' }}
          >
            <span className="material-symbols-outlined" style={{ fontSize: '18px' }}>person_add</span>
            Invite
          </button>

          {isOwner ? (
            <button
              onClick={() => setShowDeleteConfirm(true)}
              className="db-btn-outline w-full sm:w-auto justify-center"
              style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--color-error)', borderColor: 'rgba(186,26,26,0.3)', background: 'transparent' }}
            >
              <span className="material-symbols-outlined" style={{ fontSize: '18px' }}>delete</span>
              Delete Group
            </button>
          ) : (
            <button
              onClick={() => setShowLeaveConfirm(true)}
              className="db-btn-outline w-full sm:w-auto justify-center"
              style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--color-error)', borderColor: 'rgba(186,26,26,0.3)', background: 'transparent' }}
            >
              <span className="material-symbols-outlined" style={{ fontSize: '18px' }}>logout</span>
              Leave Group
            </button>
          )}
        </div>
      </div>

      {/* Summary cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
        {summaryCards.map((card, i) => (
          <div
            key={card.label}
            className="db-card db-stat-card animate-slide-up"
            style={{ animationDelay: `${i * 60}ms` }}
          >
            <div className="db-stat-top">
              <span className="db-stat-label">{card.label}</span>
              <span className={`material-symbols-outlined db-stat-icon ${card.iconColor === 'text-primary' ? 'db-stat-icon--accent' : ''}`}>{card.icon}</span>
            </div>
            <div className="db-stat-bottom">
              <h3 className={`db-stat-value ${card.valueColor === 'text-primary-container' ? 'db-stat-value--accent' : ''}`} style={card.valueColor === 'text-error' ? { color: 'var(--color-error)' } : card.valueColor === 'text-success' ? { color: 'var(--color-success)' } : {}}>
                {card.value}
              </h3>
              {card.sub && <p className="db-stat-sub">{card.sub}</p>}
            </div>
          </div>
        ))}
      </div>

      {/* Members section */}
      <div>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
          <div>
            <h3 style={{ fontSize: '20px', fontWeight: 600, color: 'var(--color-on-background)' }}>Member Balances</h3>
            <p style={{ fontSize: '12px', color: 'var(--color-secondary)', marginTop: '4px' }}>Click on a member to view their breakdown of debts.</p>
          </div>
          <div style={{ display: 'flex', gap: '8px' }}>
            {isOwner && (
              <button
                onClick={() => setShowRemoveConfirm(true)}
                disabled={!selectedMemberId || selectedMemberId === user?.id}
                className="db-btn-outline flex items-center justify-center p-2 sm:px-4"
                style={{
                  color: (!selectedMemberId || selectedMemberId === user?.id) ? 'var(--color-secondary)' : 'var(--color-error)',
                  borderColor: (!selectedMemberId || selectedMemberId === user?.id) ? 'var(--color-outline-variant)' : 'rgba(186,26,26,0.3)',
                  opacity: (!selectedMemberId || selectedMemberId === user?.id) ? 0.5 : 1
                }}
                title="Remove Person"
              >
                <span className="hidden sm:inline">Remove Person</span>
                <span className="inline sm:hidden material-symbols-outlined" style={{ fontSize: '20px' }}>person_remove</span>
              </button>
            )}
            <button
              onClick={() => setShowAddPerson(true)}
              className="db-btn-primary flex items-center justify-center p-2 sm:px-4"
              title="Add Person"
            >
              <span className="hidden sm:inline">Add Person</span>
              <span className="inline sm:hidden material-symbols-outlined" style={{ fontSize: '20px' }}>person_add</span>
            </button>
          </div>
        </div>

        <div className="db-card" style={{ padding: '20px', overflow: 'hidden' }}>
          {members.length === 0 ? (
            <div style={{ padding: '32px', textAlign: 'center', color: 'var(--color-secondary)' }}>
              <p>No members yet.</p>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
              {/* Horizontal List of Members */}
              <div style={{ display: 'flex', gap: '16px', overflowX: 'auto', paddingBottom: '8px' }}>
                {[...members].sort((a, b) => a.username.localeCompare(b.username)).map((member) => {
                  const isCurrentUser = member.user_id === user?.id
                  const isSelected = selectedMemberId === member.user_id
                  return (
                    <button
                      key={member.user_id}
                      onClick={() => setSelectedMemberId(isSelected ? null : member.user_id)}
                      style={{
                        display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px',
                        padding: '12px 16px', minWidth: '100px', borderRadius: '12px',
                        border: isSelected ? '2px solid var(--color-primary)' : '1px solid var(--color-surface-container)',
                        background: isSelected ? 'rgba(255, 95, 0, 0.05)' : 'var(--color-surface-container-lowest)',
                        cursor: 'pointer', transition: 'all 0.2s', flexShrink: 0,
                        position: 'relative'
                      }}
                    >
                      {/* Touch click indicator */}
                      <span className="material-symbols-outlined" style={{
                        position: 'absolute',
                        top: '6px',
                        right: '6px',
                        fontSize: '12px',
                        color: isSelected ? 'var(--color-primary)' : 'var(--color-secondary)',
                        opacity: isSelected ? 0.8 : 0.4,
                        transition: 'opacity 0.2s'
                      }}>
                        touch_app
                      </span>
                      <div style={{ width: '48px', height: '48px', borderRadius: '50%', backgroundColor: 'var(--color-primary-container)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <span style={{ color: 'var(--color-on-primary)', fontWeight: 600, fontSize: '16px' }}>
                          {getInitials(member.username)}
                        </span>
                      </div>
                      <div style={{ textAlign: 'center' }}>
                        <span style={{ fontSize: '13px', fontWeight: 600, color: 'var(--color-on-surface)', display: 'block' }}>
                          {member.username}
                        </span>
                        {isCurrentUser && (
                          <span style={{ fontSize: '11px', color: 'var(--color-secondary)' }}>(You)</span>
                        )}
                      </div>
                    </button>
                  )
                })}
              </div>

              {/* Debt Details for Selected Member */}
              {selectedMemberId && (
                <div style={{ borderTop: '1px solid var(--color-surface-container)', paddingTop: '20px' }}>
                  <h4 style={{ fontSize: '14px', fontWeight: 600, color: 'var(--color-on-background)', marginBottom: '16px' }}>
                    Owed to {members.find(m => m.user_id === selectedMemberId)?.username}
                  </h4>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', maxHeight: '300px', overflowY: 'auto', paddingRight: '8px' }}>
                    {(() => {
                      const owingDetails = groupBalances.filter(b => b.to === selectedMemberId);
                      if (owingDetails.length === 0) {
                        return <p style={{ fontSize: '13px', color: 'var(--color-secondary)' }}>No outstanding balances owed to this person.</p>
                      }
                      return owingDetails.map(debt => {
                        const debtor = members.find(m => m.user_id === debt.from)
                        return (
                          <div key={debt.from} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px', background: 'var(--color-surface-container-lowest)', border: '1px solid var(--color-surface-container)', borderRadius: '8px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                              <div style={{ width: '32px', height: '32px', borderRadius: '50%', backgroundColor: 'var(--color-surface-container-high)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                <span style={{ color: 'var(--color-on-surface)', fontWeight: 600, fontSize: '12px' }}>
                                  {getInitials(debtor?.username || '?')}
                                </span>
                              </div>
                              <span style={{ fontSize: '14px', fontWeight: 500, color: 'var(--color-on-surface)' }}>
                                {debtor?.username || 'Unknown'} owes
                              </span>
                            </div>
                            <span style={{ fontSize: '15px', color: 'var(--color-primary-container)', fontWeight: 600 }}>
                              {formatPHP(debt.amount)}
                            </span>
                          </div>
                        )
                      })
                    })()}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Recent Activity Section */}
      <div>
        <div className="db-card bll-list-card" style={{ padding: 0, overflow: 'hidden' }}>
          <div className="bll-list-header">
            <h3 className="db-section-title" style={{ margin: 0 }}>Recent Activity</h3>
            <button
              onClick={() => {
                setBillToEdit(null)
                setShowLogExpense(true)
              }}
              className="db-btn-primary flex items-center justify-center p-2 sm:px-4 gap-2"
              title="Log Expense"
            >
              <span className="material-symbols-outlined" style={{ fontSize: '20px' }}>receipt_long</span>
              <span className="hidden sm:inline">Log Expense</span>
            </button>
          </div>

          {!sortedBills || sortedBills.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '48px 24px', background: 'var(--color-surface-container-low)', borderTop: '1px solid var(--color-surface-container)' }}>
              <div style={{ width: '48px', height: '48px', borderRadius: '50%', background: 'var(--color-surface-container)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px', color: 'var(--color-secondary)' }}>
                <span className="material-symbols-outlined" style={{ fontSize: '24px' }}>receipt_long</span>
              </div>
              <h3 style={{ fontSize: '16px', fontWeight: 600, color: 'var(--color-on-surface)', marginBottom: '8px' }}>No expenses yet</h3>
              <p style={{ fontSize: '14px', color: 'var(--color-secondary)', margin: 0 }}>Log an expense to start splitting bills with the group.</p>
            </div>
          ) : (
            <>
              <div style={{ display: 'flex', flexDirection: 'column' }}>
                {paginatedBills.map((bill, idx) => {
                  const dateObj = new Date(bill.created_at)
                  const dateStr = dateObj.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }).toUpperCase()
                  const isYou = bill.paid_by === user?.id

                  return (
                    <button
                      key={bill.id}
                      onClick={() => setSelectedBill(bill)}
                      style={{
                        width: '100%',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '16px 20px',
                        background: 'transparent',
                        textAlign: 'left',
                        cursor: 'pointer',
                        transition: 'background 0.2s',
                        border: 'none',
                        borderBottom: idx < paginatedBills.length - 1 ? '1px solid var(--color-surface-container)' : 'none',
                      }}
                      onMouseEnter={(e) => e.currentTarget.style.backgroundColor = 'var(--color-surface-container-lowest)'}
                      onMouseLeave={(e) => e.currentTarget.style.backgroundColor = 'transparent'}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
                        <div style={{ width: '44px', height: '44px', borderRadius: '50%', background: 'var(--color-primary-fixed)', color: 'var(--color-primary-container)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                          <span className="material-symbols-outlined" style={{ fontSize: '20px' }}>receipt_long</span>
                        </div>
                        <div style={{ textAlign: 'left' }}>
                          <h4 style={{ margin: 0, fontSize: '15px', fontWeight: 600, color: 'var(--color-on-surface)', marginBottom: '2px' }}>{bill.title}</h4>
                          <p style={{ margin: 0, fontSize: '12px', color: 'var(--color-secondary)', textTransform: 'uppercase', letterSpacing: '0.02em', fontWeight: 500 }}>{dateStr}</p>
                        </div>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                        <div style={{ textAlign: 'right' }}>
                          <span style={{ fontSize: '15px', fontWeight: 500, color: 'var(--color-on-surface)', display: 'block' }}>{formatPHP(bill.total_amount)}</span>
                          <span style={{ fontSize: '11px', color: 'var(--color-secondary)' }}>Paid by {isYou ? 'You' : bill.payer_name}</span>
                        </div>
                        <span className="material-symbols-outlined" style={{ fontSize: '20px', color: 'rgba(95, 94, 95, 0.4)', flexShrink: 0 }}>chevron_right</span>
                      </div>
                    </button>
                  )
                })}
              </div>

              {/* Centered Pagination Controls inside the Card */}
              {totalPages > 1 && (
                <div style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '8px',
                  padding: '16px 20px',
                  borderTop: '1px solid var(--color-surface-container)'
                }}>
                  {getPaginationRange(safeActivityPage, totalPages).map((pageNum, idx) => {
                    if (pageNum === '...') {
                      return (
                        <span
                          key={`dots-${idx}`}
                          style={{
                            color: 'var(--color-secondary)',
                            fontSize: '15px',
                            fontWeight: '600',
                            width: '36px',
                            textAlign: 'center'
                          }}
                        >
                          ...
                        </span>
                      )
                    }

                    const isActive = pageNum === safeActivityPage
                    return (
                      <button
                        key={pageNum}
                        onClick={() => setActivityPage(pageNum)}
                        style={{
                          border: 'none',
                          background: isActive ? 'var(--color-primary)' : 'transparent',
                          color: isActive ? '#ffffff' : 'var(--color-primary)',
                          fontSize: '15px',
                          fontWeight: isActive ? '700' : '600',
                          fontFamily: 'var(--font-headline)',
                          width: '36px',
                          height: '36px',
                          borderRadius: '50%',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          cursor: 'pointer',
                          transition: 'all 0.2s cubic-bezier(0.4, 0, 0.2, 1)',
                          boxShadow: isActive ? '0 4px 12px rgba(166, 59, 0, 0.25)' : 'none',
                          border: isActive ? 'none' : '1px solid rgba(166, 59, 0, 0.15)'
                        }}
                      >
                        {pageNum}
                      </button>
                    )
                  })}
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Share modal */}
      <ShareGroupModal isOpen={showShare} onClose={() => setShowShare(false)} group={group} />

      {/* Expense Modals */}
      <LogExpenseModal
        isOpen={showLogExpense || !!billToEdit}
        onClose={() => {
          setShowLogExpense(false)
          setBillToEdit(null)
        }}
        group={group}
        members={members}
        billToEdit={billToEdit}
      />
      <TransactionDetailModal
        isOpen={!!selectedBill}
        onClose={() => setSelectedBill(null)}
        onEdit={(bill) => {
          setBillToEdit(bill)
          setSelectedBill(null)
        }}
        bill={selectedBill}
        members={members}
        group={group}
      />

      {/* Add Person Modal */}
      <Modal isOpen={showAddPerson} onClose={() => setShowAddPerson(false)} title="Add Person" size="sm">
        <form onSubmit={handleAddPerson} className="modal-content" style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <label style={{ fontSize: '13px', fontWeight: 500, color: 'var(--color-on-surface)' }}>Person Name</label>
            <input
              type="text"
              autoFocus
              className="modal-input"
              placeholder="e.g. Alex"
              value={newPersonName}
              onChange={(e) => setNewPersonName(e.target.value)}
              disabled={operatingPerson}
            />
          </div>
          <div className="modal-actions" style={{ justifyContent: 'flex-end', marginTop: '8px' }}>
            <button type="submit" className="modal-btn-primary" disabled={operatingPerson || !newPersonName.trim()}>
              {operatingPerson ? 'Adding...' : 'Add Person'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Remove Person Confirm Modal */}
      <Modal isOpen={showRemoveConfirm} onClose={() => setShowRemoveConfirm(false)} title="Remove Person" size="sm">
        <div className="modal-content" style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
          <p style={{ fontSize: '14px', color: 'var(--color-on-surface)', lineHeight: '1.5', paddingTop: '12px' }}>
            Are you sure you want to remove <strong>{members.find(m => m.user_id === selectedMemberId)?.username}</strong> from this group? This action cannot be undone.
          </p>
          <div className="modal-actions" style={{ justifyContent: 'flex-end', marginTop: '0px' }}>
            <button
              type="button"
              onClick={handleConfirmRemovePerson}
              className="modal-btn-primary"
              style={{ background: 'var(--color-error)', color: '#fff' }}
              disabled={operatingPerson}
            >
              {operatingPerson ? 'Removing...' : 'Remove'}
            </button>
          </div>
        </div>
      </Modal>

      {/* Edit Group Modal */}
      <Modal isOpen={showEditGroup} onClose={() => setShowEditGroup(false)} title="Edit Group" size="md">
        <p className="modal-subtitle">
          Update group settings like the name, icon, or pin below.
        </p>

        <form onSubmit={handleEditGroup} className="modal-form">
          <div className="modal-field">
            <label className="modal-label">Group Name</label>
            <input
              type="text"
              autoFocus
              className="modal-input"
              value={editForm.name}
              onChange={(e) => setEditForm(prev => ({ ...prev, name: e.target.value }))}
              placeholder="e.g. Weekend in Vegas"
              disabled={savingEdit}
              required
            />
          </div>

          <div className="modal-field">
            <label className="modal-label">Group Icon</label>
            <div className="icon-picker-grid">
              {GROUP_ICONS.map((item) => {
                const isSelected = editForm.icon === item.icon
                return (
                  <button
                    key={item.icon}
                    type="button"
                    title={item.label}
                    onClick={() => setEditForm(prev => ({ ...prev, icon: item.icon, iconColor: item.color }))}
                    className={`icon-picker-btn ${isSelected ? 'selected' : ''}`}
                  >
                    <span
                      className="material-symbols-outlined text-xl"
                      style={{ color: isSelected ? item.color : '#5f5e5f' }}
                    >
                      {item.icon}
                    </span>
                  </button>
                )
              })}
            </div>
          </div>

          <div className="modal-field">
            <label className="modal-label">Group PIN (Optional)</label>
            <input
              type="password"
              inputMode="numeric"
              maxLength={4}
              value={editForm.pin}
              onChange={(e) => setEditForm(prev => ({ ...prev, pin: e.target.value.replace(/\D/g, '') }))}
              placeholder="4-digit PIN"
              className="modal-input"
              style={{ textAlign: 'center', letterSpacing: '0.4em' }}
              disabled={savingEdit}
            />
          </div>

          <div className="border-t border-outline-variant/30 mt-2" />

          <div className="modal-actions">
            <button type="submit" className="modal-btn-primary" disabled={savingEdit || !editForm.name.trim()}>
              {savingEdit ? 'Editing...' : 'Edit Group'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete Group Confirm Modal */}
      <Modal isOpen={showDeleteConfirm} onClose={() => setShowDeleteConfirm(false)} title="Delete Group" size="sm">
        <div className="modal-content" style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
          <p style={{ fontSize: '14px', color: 'var(--color-on-surface)', lineHeight: '1.5' }}>
            Are you sure you want to delete <strong>{group.name}</strong>?<br /><br />
            <span style={{ color: 'var(--color-error)' }}>WARNING:</span> This will permanently erase all members, balances, and history. This action cannot be reverted.
          </p>
          <div className="modal-actions" style={{ justifyContent: 'flex-end', marginTop: '0px' }}>
            <button
              type="button"
              onClick={handleConfirmDeleteGroup}
              className="modal-btn-primary"
              style={{ background: 'var(--color-error)', color: '#fff' }}
              disabled={operatingPerson}
            >
              {operatingPerson ? 'Deleting...' : 'Delete Forever'}
            </button>
          </div>
        </div>
      </Modal>

      {/* Removed from Group Modal */}
      <Modal isOpen={showRemovedModal} onClose={() => navigate('/dashboard', { replace: true })} title="Access Removed" size="sm">
        <div className="modal-content" style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
          <p style={{ fontSize: '15px', color: 'var(--color-on-surface-variant)', lineHeight: '1.5' }}>
            You have been removed from the group <strong>{group?.name || 'this group'}</strong>. You no longer have access to its details, transactions, and balances.
          </p>
          <div className="modal-actions" style={{ marginTop: '0px' }}>
            <button
              type="button"
              onClick={() => navigate('/dashboard', { replace: true })}
              className="modal-btn-primary"
              style={{ width: '100%' }}
            >
              Go to Dashboard
            </button>
          </div>
        </div>
      </Modal>

      {/* Leave Group Confirm Modal */}
      <Modal isOpen={showLeaveConfirm} onClose={() => setShowLeaveConfirm(false)} title="Leave Group" size="sm">
        <div className="modal-content" style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
          <p style={{ fontSize: '14px', color: 'var(--color-on-surface)', lineHeight: '1.5' }}>
            Are you sure you want to leave the group <strong>{group?.name}</strong>?<br /><br />
            You will no longer be able to log expenses or view balances in this circle.
          </p>
          <div className="modal-actions" style={{ justifyContent: 'flex-end', marginTop: '0px' }}>
            <button
              type="button"
              onClick={handleLeaveGroup}
              className="modal-btn-primary"
              style={{ background: 'var(--color-error)', color: '#fff', width: '100%' }}
              disabled={operatingPerson}
            >
              {operatingPerson ? 'Leaving...' : 'Leave Group'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
