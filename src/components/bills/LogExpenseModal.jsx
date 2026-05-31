import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { useAuth } from '../../context/AuthContext'
import { useBills } from '../../context/BillsContext'
import { useGroups } from '../../context/GroupsContext'
import { getGroupMembers } from '../../lib/supabase'
import { getInitials } from '../../lib/constants'

export default function LogExpenseModal({ isOpen, onClose, group, members, billToEdit }) {
  const { user } = useAuth()
  const { addBill, updateBill, fetchUserBills, fetchUserBalances } = useBills()
  const { groups } = useGroups()

  const [selectedGroupId, setSelectedGroupId] = useState('')
  const [activeMembers, setActiveMembers] = useState([])
  const [loadingMembers, setLoadingMembers] = useState(false)

  const [tab, setTab] = useState('equal') // 'equal' | 'custom'
  const [title, setTitle] = useState('New Expense')
  const [isEditingTitle, setIsEditingTitle] = useState(false)
  const [payerId, setPayerId] = useState(user?.id || '')

  const memberIds = useMemo(() => activeMembers?.map((m) => m.user_id) || [], [activeMembers])

  // Handle group initialization and group change
  useEffect(() => {
    if (!isOpen) return

    if (group && members) {
      setSelectedGroupId(group.id)
      setActiveMembers(members)
      return
    }

    if (group) {
      setSelectedGroupId(group.id)
    } else {
      // Default to "Group" placeholder value (empty string) for global creation
      setSelectedGroupId('')
      setActiveMembers([])
    }
  }, [isOpen, group, members])

  // Fetch members when selectedGroupId changes
  useEffect(() => {
    if (!selectedGroupId || !isOpen) {
      setActiveMembers([])
      return
    }

    // If it's the prop group and we already have prop members, don't re-fetch
    if (group && selectedGroupId === group.id && members) {
      setActiveMembers(members)
      return
    }

    let isMounted = true
    async function fetchMembers() {
      setLoadingMembers(true)
      try {
        const { data } = await getGroupMembers(selectedGroupId)
        if (isMounted && data) {
          setActiveMembers(data)
        }
      } catch (err) {
        console.error('Failed to fetch members:', err)
      } finally {
        if (isMounted) setLoadingMembers(false)
      }
    }

    fetchMembers()
    return () => { isMounted = false }
  }, [selectedGroupId, isOpen, group, members])

  // Ensure payerId is always valid for the active group members
  useEffect(() => {
    if (memberIds.length > 0) {
      if (!payerId || !memberIds.includes(payerId)) {
        if (memberIds.includes(user?.id)) {
          setPayerId(user.id)
        } else {
          setPayerId(memberIds[0])
        }
      }
    }
  }, [memberIds, payerId, user?.id])

  // Array of { id, name, price, assigned_to: [userIds] }
  const [items, setItems] = useState([
    { id: Date.now().toString(), name: '', price: '', assigned_to: [] }
  ])

  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (billToEdit && isOpen) {
      setTitle(billToEdit.title)
      setPayerId(billToEdit.paid_by)
      if (billToEdit.items && billToEdit.items.length > 0) {
        setItems(billToEdit.items.map(i => ({
          ...i,
          id: i.id || Date.now().toString() + Math.random(),
          price: i.price.toString()
        })))
        
        // Determine tab
        const totalMembers = memberIds.length
        let isEqual = true
        for (const item of billToEdit.items) {
          if (item.assigned_to?.length !== totalMembers) {
            isEqual = false
            break
          }
        }
        setTab(isEqual ? 'equal' : 'custom')
      }
    } else if (isOpen) {
      // Reset for new bill
      setTitle('New Expense')
      setPayerId(user?.id || '')
      setItems([{ id: Date.now().toString(), name: '', price: '', assigned_to: memberIds }])
      setTab('equal')
    }
  }, [billToEdit, isOpen, memberIds, user?.id])

  const totalAmount = useMemo(() => {
    return items.reduce((sum, item) => sum + (parseFloat(item.price) || 0), 0)
  }, [items])

  useEffect(() => {
    if (tab !== 'equal') return
    setItems((currentItems) => {
      const needsSync = currentItems.some((item) => (
        item.assigned_to.length !== memberIds.length ||
        memberIds.some((memberId) => !item.assigned_to.includes(memberId))
      ))
      if (!needsSync) return currentItems
      return currentItems.map((item) => ({ ...item, assigned_to: memberIds }))
    })
  }, [tab, memberIds])

  useEffect(() => {
    if (!isOpen) return
    function onKey(e) {
      if (e.key === 'Escape') resetAndClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [isOpen])

  useEffect(() => {
    document.body.style.overflow = isOpen ? 'hidden' : ''
    return () => { document.body.style.overflow = '' }
  }, [isOpen])

  function handleAddItem() {
    setItems([
      ...items,
      { id: Date.now().toString(), name: '', price: '', assigned_to: tab === 'equal' ? memberIds : [] }
    ])
  }

  function handleRemoveItem(id) {
    if (items.length === 1) return
    setItems(items.filter(item => item.id !== id))
  }

  function updateItem(id, field, value) {
    setItems(items.map(item => item.id === id ? { ...item, [field]: value } : item))
  }

  function toggleAssignee(itemId, userId) {
    setItems(items.map(item => {
      if (item.id !== itemId) return item
      const newAssigned = item.assigned_to.includes(userId)
        ? item.assigned_to.filter(id => id !== userId)
        : [...item.assigned_to, userId]
      return { ...item, assigned_to: newAssigned }
    }))
  }

  async function handleSubmit(e) {
    e?.preventDefault()
    setError('')

    if (!selectedGroupId) {
      setError('Please select a group first.')
      return
    }

    if (!title.trim()) {
      setError('Please provide a title for this expense.')
      return
    }

    if (!payerId) {
      setError('Please select who paid.')
      return
    }

    const validItems = items.filter(i => i.name.trim() && parseFloat(i.price) > 0)
    if (validItems.length === 0) {
      setError('Please add at least one valid item with a price.')
      return
    }

    for (const item of validItems) {
      if (item.assigned_to.length === 0) {
        setError(`Item "${item.name}" must be assigned to at least one person.`)
        return
      }
    }

    setLoading(true)
    try {
      const billData = {
        group_id: selectedGroupId,
        title: title.trim(),
        paid_by: payerId,
        created_by: user.id,
        items: validItems.map(i => ({
          name: i.name,
          price: parseFloat(i.price),
          assigned_to: i.assigned_to
        }))
      }

      if (billToEdit) {
        await updateBill(billToEdit.id, billData)
      } else {
        await addBill(billData)
      }
      
      // Also refresh user data if globally updated
      if (user?.id) {
        fetchUserBills(user.id).catch(() => {})
        fetchUserBalances(user.id).catch(() => {})
      }
      
      resetAndClose()
    } catch (err) {
      setError(err.message || 'Failed to save expense.')
    } finally {
      setLoading(false)
    }
  }

  function resetAndClose() {
    setIsEditingTitle(false)
    setError('')
    onClose()
  }

  if (!isOpen) return null

  const modalContent = (
    <div className="modal-overlay" role="dialog" aria-modal="true" aria-label="Log New Expense">
      <div className="modal-backdrop" onClick={resetAndClose} />

      <div className="lem-panel">

        {/* ── Header ── */}
        <header className="lem-header">
          <div className="lem-header-left">
            <div className="lem-header-icon">
              <span className="material-symbols-outlined">receipt_long</span>
            </div>
            <div>
              {isEditingTitle ? (
                <input
                  type="text"
                  autoFocus
                  onBlur={() => setIsEditingTitle(false)}
                  onKeyDown={(e) => { if (e.key === 'Enter') setIsEditingTitle(false) }}
                  value={title}
                  onChange={e => setTitle(e.target.value)}
                  className="lem-title-input"
                />
              ) : (
                <button
                  type="button"
                  className="lem-title-btn"
                  onClick={() => setIsEditingTitle(true)}
                  title="Click to rename"
                >
                  <span className="lem-title-text">{title || 'New Expense'}</span>
                  <span className="material-symbols-outlined lem-title-edit-icon">edit</span>
                </button>
              )}
              
              {groups && groups.length > 0 ? (
                <div className="lem-group-select-container">
                  <select
                    value={selectedGroupId}
                    onChange={(e) => setSelectedGroupId(e.target.value)}
                    className="lem-group-dropdown"
                    required
                  >
                    <option value="" disabled>Group</option>
                    {groups.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.name}
                      </option>
                    ))}
                  </select>
                  <span className="lem-group-members-count">
                    · {loadingMembers ? 'Loading…' : `${activeMembers?.length ?? 0} members`}
                  </span>
                </div>
              ) : (
                <p className="lem-header-sub">
                  {group?.name ?? 'Loading…'} · {activeMembers?.length ?? 0} members
                </p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={resetAndClose}
            className="modal-close-btn"
            aria-label="Close"
          >
            <span className="material-symbols-outlined">close</span>
          </button>
        </header>

        {/* ── Scrollable body ── */}
        <div className="lem-body">

          {/* Error banner */}
          {error && (
            <div className="lem-error">
              <span className="material-symbols-outlined">error</span>
              <p>{error}</p>
            </div>
          )}

          {/* Split toggle */}
          <div className="lem-section">
            <div className="lem-toggle lem-toggle--full">
              <button
                type="button"
                onClick={() => setTab('equal')}
                className={`lem-toggle-btn ${tab === 'equal' ? 'lem-toggle-btn--active' : ''}`}
              >
                <span className="material-symbols-outlined">balance</span>
                Split Equally
              </button>
              <button
                type="button"
                onClick={() => setTab('custom')}
                className={`lem-toggle-btn ${tab === 'custom' ? 'lem-toggle-btn--active' : ''}`}
              >
                <span className="material-symbols-outlined">tune</span>
                Custom Split
              </button>
            </div>
            {tab === 'custom' && (
              <p className="lem-toggle-hint">
                Select which members share each item. Tap a name to toggle them in or out.
              </p>
            )}
          </div>

          {/* Items section */}
          <div className="lem-section">
            <div className="lem-section-header">
              <h2 className="lem-section-title">Itemized Details</h2>
              <button
                type="button"
                onClick={handleAddItem}
                className="lem-add-item-btn"
              >
                <span className="material-symbols-outlined">add_circle</span>
                Add Item
              </button>
            </div>

            {/* Column headers */}
            <div className="lem-item-cols-header">
              <span>Item</span>
              <span className="lem-col-right">Amount</span>
              <span />
            </div>

            <div className="lem-items-list">
              {items.map((item) => (
                <div key={item.id} className="lem-item-card">
                  {/* Main row: name | price | delete */}
                  <div className="lem-item-row">
                    <div className="lem-item-name-cell">
                      <input
                        className="lem-item-input"
                        placeholder="What was it for?"
                        type="text"
                        value={item.name}
                        onChange={(e) => updateItem(item.id, 'name', e.target.value)}
                      />
                    </div>
                    <div className="lem-item-price-cell">
                      <span className="lem-currency">₱</span>
                      <input
                        className="lem-price-input"
                        placeholder="0.00"
                        type="number"
                        step="0.01"
                        min="0"
                        value={item.price}
                        onChange={(e) => updateItem(item.id, 'price', e.target.value)}
                      />
                    </div>
                    <div className="lem-item-delete-cell">
                      <button
                        type="button"
                        onClick={() => handleRemoveItem(item.id)}
                        disabled={items.length === 1}
                        className="lem-delete-btn"
                        title="Remove item"
                      >
                        <span className="material-symbols-outlined">delete</span>
                      </button>
                    </div>
                  </div>

                  {/* Custom split: member chips row */}
                  {tab === 'custom' && (
                    <div className="lem-member-chips">
                      {activeMembers?.map((m) => {
                        const isSelected = item.assigned_to.includes(m.user_id)
                        return (
                          <button
                            key={m.user_id}
                            type="button"
                            onClick={() => toggleAssignee(item.id, m.user_id)}
                            className={`lem-chip ${isSelected ? 'lem-chip--on' : 'lem-chip--off'}`}
                          >
                            <span className="lem-chip-avatar">{getInitials(m.username)}</span>
                            <span className="lem-chip-name">
                              {m.user_id === user?.id ? `${m.username} (you)` : m.username}
                            </span>
                            <span className="material-symbols-outlined lem-chip-check">
                              {isSelected ? 'check' : 'add'}
                            </span>
                          </button>
                        )
                      })}
                    </div>
                  )}

                  {/* Equal split: show assigned count badge */}
                  {tab === 'equal' && (
                    <div className="lem-equal-badge">
                      <span className="material-symbols-outlined">group</span>
                      Split equally among all {memberIds.length} members
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Total */}
          <div className="lem-section">
            <div className="lem-total-card">
              <div>
                <p className="lem-total-label">Total Amount</p>
                <p className="lem-total-value">₱{totalAmount.toFixed(2)}</p>
              </div>
              <div className="lem-total-icon">
                <span className="material-symbols-outlined">calculate</span>
              </div>
            </div>
          </div>

          {/* Selectors */}
          <div className="lem-section">
            <div className="lem-field">
              <label className="lem-label">Who paid?</label>
              <div className="lem-select-wrap">
                <select
                  value={payerId}
                  onChange={(e) => setPayerId(e.target.value)}
                  className="lem-select"
                >
                  {activeMembers?.map(m => (
                    <option key={m.user_id} value={m.user_id}>
                      {m.user_id === user?.id ? `Me (${m.username})` : m.username}
                    </option>
                  ))}
                </select>
                <span className="material-symbols-outlined lem-select-chevron">expand_more</span>
              </div>
            </div>
          </div>
        </div>

        {/* ── Footer ── */}
        <footer className="lem-footer">
          <button
            type="button"
            onClick={resetAndClose}
            className="lem-btn-cancel"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            disabled={loading || totalAmount === 0}
            className="lem-btn-save"
          >
            {loading ? (
              <>
                <span className="lem-spinner" />
                Saving…
              </>
            ) : (
              <>
                <span className="material-symbols-outlined">check_circle</span>
                Save Expense
              </>
            )}
          </button>
        </footer>
      </div>
    </div>
  )

  return createPortal(modalContent, document.body)
}
