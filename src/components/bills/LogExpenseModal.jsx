import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { useAuth } from '../../context/AuthContext'
import { useBills } from '../../context/BillsContext'
import { getInitials } from '../../lib/constants'
import OnboardingTour from '../ui/OnboardingTour'
import ReceiptScannerModal from './ReceiptScannerModal'

function cleanUsername(name) {
  if (!name) return ''
  return name.replace(/\s*\((Guest|Dummy)\)\s*$/i, '')
}

export default function LogExpenseModal({ isOpen, onClose, onCancel, group, members, billToEdit, prefilledReceipt, skipBackdrop, animationType }) {
  const { user, updateOnboardingStatus } = useAuth()
  const { addBill, updateBill } = useBills()

  const [tab, setTab] = useState('equal') // 'equal' | 'custom'
  const [title, setTitle] = useState('New Expense')
  const [isEditingTitle, setIsEditingTitle] = useState(false)
  const [payerId, setPayerId] = useState(user?.id || '')
  const [showTour, setShowTour] = useState(false)
  const [showCustomTour, setShowCustomTour] = useState(false)
  const [showScanner, setShowScanner] = useState(false)
  const [aiNotice, setAiNotice] = useState('')

  useEffect(() => {
    if (!isOpen || !user?.id) {
      setShowTour(false)
      return
    }

    const tourCompleted = user.onboarding_status?.lem_tour_completed
    if (!tourCompleted) {
      const timer = setTimeout(() => {
        setShowTour(true)
      }, 800)
      return () => clearTimeout(timer)
    }
  }, [isOpen, user])

  useEffect(() => {
    if (!isOpen || !user?.id || tab !== 'custom' || showTour) {
      setShowCustomTour(false)
      return
    }

    const customTourCompleted = user.onboarding_status?.lem_custom_tour_completed
    if (!customTourCompleted) {
      const timer = setTimeout(() => {
        setShowCustomTour(true)
      }, 500)
      return () => clearTimeout(timer)
    }
  }, [isOpen, user, tab, showTour])

  const customTourSteps = [
    {
      targetSelector: '#tour-lem-custom-members',
      title: 'Assign Item Splitting 👥',
      content: 'In Custom Split mode, you can tap on each person\'s name chip to toggle whether they are included in sharing this specific item\'s cost!'
    }
  ]


  const tourSteps = [
    {
      targetSelector: '#tour-lem-title',
      title: 'Expense Title 📝',
      content: 'Click the title to rename it. Give your transaction a clear, descriptive name (e.g. Lunch split).'
    },
    {
      targetSelector: '#tour-lem-split-type',
      title: 'Choose Split Method ⚖️',
      content: 'Choose "Split Equally" to share the total cost evenly, or "Custom Split" to select exactly who owes for which item.'
    },
    {
      targetSelector: '#tour-lem-items',
      title: 'Add Items & Prices 🏷️',
      content: 'Add your individual item details and costs. Tap "Add Item" to add more items.'
    },
    {
      targetSelector: '#tour-lem-payer',
      title: 'Select Payer 💳',
      content: 'Choose who paid for the expense. This person will be credited, and others will owe them their respective share.'
    }
  ]


  const memberIds = useMemo(() => members?.map((m) => m.user_id) || [], [members])

  // Array of { id, name, price, assigned_to: [userIds] }
  const [items, setItems] = useState([
    { id: Date.now().toString(), name: '', price: '', assigned_to: memberIds }
  ])

  const [serviceCharge, setServiceCharge] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (billToEdit && isOpen) {
      setTitle(billToEdit.title)
      setPayerId(billToEdit.paid_by)
      if (billToEdit.items && billToEdit.items.length > 0) {
        // Find if there is a Service Charge item
        const scItem = billToEdit.items.find(i => i.name === 'Service Charge')
        if (scItem) {
          setServiceCharge(scItem.price.toString())
        } else {
          setServiceCharge('')
        }

        const filteredItems = billToEdit.items.filter(i => i.name !== 'Service Charge')
        setItems(filteredItems.map(i => ({
          ...i,
          id: i.id || Date.now().toString() + Math.random(),
          price: i.price.toString()
        })))

        // Determine tab
        const totalMembers = memberIds.length
        let isEqual = true
        for (const item of filteredItems) {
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
      setServiceCharge('')
    }
  }, [billToEdit, isOpen, memberIds, user?.id])

  function applyScannedData(receiptData) {
    if (!receiptData) return
    if (receiptData.merchant) setTitle(receiptData.merchant)
    if (receiptData.items && receiptData.items.length > 0) {
      setItems(
        receiptData.items.map((item, idx) => ({
          id: Date.now().toString() + '_' + idx,
          name: item.name,
          price: item.price.toString(),
          assigned_to: memberIds
        }))
      )
    }
    if (receiptData.serviceCharge !== undefined) {
      setServiceCharge(receiptData.serviceCharge > 0 ? receiptData.serviceCharge.toString() : '')
    }
    setAiNotice('Receipt items auto-filled with Gemini AI! ✨')
    setTimeout(() => setAiNotice(''), 4500)
  }

  useEffect(() => {
    if (prefilledReceipt && isOpen) {
      applyScannedData(prefilledReceipt)
    }
  }, [prefilledReceipt, isOpen])

  const totalAmount = useMemo(() => {
    const itemsTotal = items.reduce((sum, item) => sum + (parseFloat(item.price) || 0), 0)
    const chargeVal = parseFloat(serviceCharge) || 0
    return itemsTotal + chargeVal
  }, [items, serviceCharge])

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
      const chargeVal = parseFloat(serviceCharge) || 0
      const finalItems = validItems.map(i => ({
        name: i.name,
        price: parseFloat(i.price),
        assigned_to: i.assigned_to
      }))

      if (chargeVal > 0) {
        const participants = Array.from(new Set(validItems.flatMap(i => i.assigned_to)))
        finalItems.push({
          name: 'Service Charge',
          price: chargeVal,
          assigned_to: participants.length > 0 ? participants : memberIds
        })
      }

      const billData = {
        group_id: group.id,
        title: title.trim(),
        paid_by: payerId,
        created_by: user.id,
        items: finalItems
      }

      if (billToEdit) {
        await updateBill(billToEdit.id, billData)
      } else {
        await addBill(billData)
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

  function handleCancelClick() {
    setIsEditingTitle(false)
    setError('')
    if (onCancel) {
      onCancel()
    } else {
      onClose()
    }
  }

  if (!isOpen) return null

  const panelClass = animationType === 'forward'
    ? 'lem-transition-forward'
    : animationType === 'backward'
    ? 'lem-transition-backward'
    : ''

  const modalContent = (
    <div className="modal-overlay" role="dialog" aria-modal="true" aria-label="Log New Expense">
      <div className={`modal-backdrop ${skipBackdrop ? 'skip-animation' : ''}`} onClick={resetAndClose} />

      <div className={`lem-panel ${panelClass}`}>

        {/* ── Header ── */}
        <header className="lem-header">
          <div className="lem-header-left" id="tour-lem-title">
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
              <p className="lem-header-sub">
                {group?.name ?? 'Loading…'} · {members?.length ?? 0} members
              </p>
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

          {/* AI Success Banner */}
          {aiNotice && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', background: '#dcfce7', color: '#166534', padding: '10px 14px', borderRadius: '12px', marginBottom: '8px', fontSize: '13px', fontWeight: 600 }}>
              <span className="material-symbols-outlined" style={{ fontSize: '18px' }}>auto_awesome</span>
              <span>{aiNotice}</span>
            </div>
          )}

          {/* Split toggle */}
          <div className="lem-section" id="tour-lem-split-type">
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
                Select which members share each item.
              </p>
            )}
          </div>

          {/* Items section */}
          <div className="lem-section" id="tour-lem-items">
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
              {items.map((item, index) => (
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
                    <div className="lem-member-chips" id={index === 0 ? "tour-lem-custom-members" : undefined}>
                      {members?.map((m) => {
                        const isSelected = item.assigned_to.includes(m.user_id)
                        return (
                          <button
                            key={m.user_id}
                            type="button"
                            onClick={() => toggleAssignee(item.id, m.user_id)}
                            className={`lem-chip ${isSelected ? 'lem-chip--on' : 'lem-chip--off'}`}
                            style={m.is_offline ? { borderStyle: 'dashed', borderColor: 'var(--color-outline-variant)' } : {}}
                          >
                            <span
                              className="lem-chip-avatar"
                              style={m.is_offline && !isSelected ? { backgroundColor: 'var(--color-surface-container-highest)', color: 'var(--color-secondary)' } : {}}
                            >
                              {getInitials(cleanUsername(m.username))}
                            </span>
                            <span className="lem-chip-name">
                              {m.user_id === user?.id ? `${cleanUsername(m.username)} (you)` : cleanUsername(m.username)}
                              {m.is_offline && <span style={{ fontSize: '9px', opacity: 0.65, marginLeft: '3px' }}>(Dummy)</span>}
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

          {/* Service Charge */}
          <div className="lem-section">
            <div className="lem-item-card">
              <div className="lem-item-row" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%', gap: '16px' }}>
                <div style={{ flex: 1, display: 'flex', alignItems: 'center' }}>
                  <span style={{ fontSize: '14px', fontWeight: 500, color: 'var(--color-on-surface)' }}>
                    Service Charge
                  </span>
                  <span style={{ fontSize: '11px', color: 'var(--color-secondary)', marginLeft: '6px' }}>
                    (Optional)
                  </span>
                </div>
                <div className="lem-item-price-cell">
                  <span className="lem-currency">₱</span>
                  <input
                    className="lem-price-input"
                    placeholder="0.00"
                    type="number"
                    step="0.01"
                    min="0"
                    value={serviceCharge}
                    onChange={(e) => setServiceCharge(e.target.value)}
                  />
                </div>
              </div>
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
          <div className="lem-section" id="tour-lem-payer">
            <div className="lem-field">
              <label className="lem-label">Who paid?</label>
              <div className="lem-select-wrap">
                <select
                  value={payerId}
                  onChange={(e) => setPayerId(e.target.value)}
                  className="lem-select"
                >
                  {members?.map(m => (
                    <option key={m.user_id} value={m.user_id}>
                      {m.user_id === user?.id ? `Me (${cleanUsername(m.username)})` : `${cleanUsername(m.username)}${m.is_offline ? ' (Dummy)' : ''}`}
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
            onClick={handleCancelClick}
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

      {showTour && (
        <OnboardingTour
          steps={tourSteps}
          onComplete={() => {
            if (user?.id) {
              updateOnboardingStatus('lem_tour_completed', true)
            }
            setShowTour(false)
          }}
          onSkip={() => {
            if (user?.id) {
              updateOnboardingStatus('lem_tour_completed', true)
            }
            setShowTour(false)
          }}
        />
      )}

      {showCustomTour && (
        <OnboardingTour
          steps={customTourSteps}
          onComplete={() => {
            if (user?.id) {
              updateOnboardingStatus('lem_custom_tour_completed', true)
            }
            setShowCustomTour(false)
          }}
          onSkip={() => {
            if (user?.id) {
              updateOnboardingStatus('lem_custom_tour_completed', true)
            }
            setShowCustomTour(false)
          }}
        />
      )}

      <ReceiptScannerModal
        isOpen={showScanner}
        onClose={() => setShowScanner(false)}
        onApplyReceipt={applyScannedData}
      />
    </div>
  )

  return createPortal(modalContent, document.body)
}
