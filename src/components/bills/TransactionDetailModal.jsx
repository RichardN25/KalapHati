import { createPortal } from 'react-dom'
import { useEffect, useState } from 'react'
import { useAuth } from '../../context/AuthContext'
import { useBills } from '../../context/BillsContext'
import { getInitials, formatPHP } from '../../lib/constants'
import Modal from '../ui/Modal'

export default function TransactionDetailModal({ isOpen, onClose, bill, members, onEdit }) {
  const { user } = useAuth()
  const { removeBill, markSettled, markUnsettled } = useBills()

  // Optimistic local settlement state
  const [localSettlements, setLocalSettlements] = useState({})
  
  // Delete confirm modal state
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false)
  const [isDeleting, setIsDeleting] = useState(false)

  // Re-sync local state whenever the bill prop changes
  useEffect(() => {
    if (!bill) return
    const map = {}
    bill.settlements?.forEach((s) => {
      map[s.user_id] = s.is_settled
    })
    setLocalSettlements(map)
  }, [bill])

  // Escape key
  useEffect(() => {
    if (!isOpen) return
    const onKey = (e) => { 
      // Only close if delete confirm is not open
      if (e.key === 'Escape' && !showDeleteConfirm) onClose() 
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [isOpen, onClose, showDeleteConfirm])

  // Body scroll lock
  useEffect(() => {
    document.body.style.overflow = isOpen ? 'hidden' : ''
    return () => { document.body.style.overflow = '' }
  }, [isOpen])

  if (!isOpen || !bill) return null

  // Build split breakdown
  const breakdown = {}
  members.forEach((m) => {
    breakdown[m.user_id] = {
      user: m,
      amount: 0,
      isPayer: bill.paid_by === m.user_id,
      isSettled: localSettlements[m.user_id] ?? false,
    }
  })

  const totalMembers = members.length
  let isEqualSplit = true

  bill.items.forEach((item) => {
    const count = item.assigned_to?.length || 0
    if (count > 0) {
      if (count !== totalMembers) isEqualSplit = false
      const share = item.price / count
      item.assigned_to.forEach((uid) => {
        if (breakdown[uid]) breakdown[uid].amount += share
      })
    }
  })

  const involvedMembers = Object.values(breakdown)
    .filter((b) => b.amount > 0 || b.isPayer)
    .sort((a, b) => b.amount - a.amount)

  // Handlers
  async function handleConfirmDelete() {
    setIsDeleting(true)
    try {
      await removeBill(bill.id, bill.group_id)
      setShowDeleteConfirm(false)
      onClose()
    } catch (err) {
      alert(err.message)
      setIsDeleting(false)
    }
  }

  async function handleToggleSettle(targetUserId, currentlySettled) {
    setLocalSettlements((prev) => ({ ...prev, [targetUserId]: !currentlySettled }))
    try {
      if (currentlySettled) {
        await markUnsettled(bill.id, targetUserId, bill.group_id)
      } else {
        await markSettled(bill.id, targetUserId, bill.group_id)
      }
    } catch (err) {
      setLocalSettlements((prev) => ({ ...prev, [targetUserId]: currentlySettled }))
      alert(err.message)
    }
  }

  // Date formatting
  const dateObj = new Date(bill.created_at)
  const dateStr = dateObj.toLocaleDateString('en-US', {
    weekday: 'long', month: 'long', day: 'numeric',
  }).toUpperCase()
  const timeStr = dateObj.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })

  // Render
  const content = (
    <div className="modal-overlay" role="dialog" aria-modal="true" aria-label="Transaction Details">
      <div className="modal-backdrop" onClick={() => !showDeleteConfirm && onClose()} />

      <div className="lem-panel">
        <header className="lem-header">
          <div className="lem-header-left">
            <div className="lem-header-icon">
              <span className="material-symbols-outlined">restaurant</span>
            </div>
            <div>
              <p className="lem-title-text">{bill.title}</p>
              <p className="lem-header-sub">{dateStr} · {timeStr}</p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="modal-close-btn" aria-label="Close">
            <span className="material-symbols-outlined">close</span>
          </button>
        </header>

        <div className="lem-body">
          <div className="lem-section">
            <div style={{ display: 'flex', gap: '12px' }}>
              <div style={{
                flex: 1, padding: '14px 16px',
                background: 'var(--color-surface-container-low)',
                borderRadius: 14, border: '1px solid var(--color-surface-container)',
                display: 'flex', flexDirection: 'column', alignItems: 'center',
              }}>
                <span style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--color-secondary)', marginBottom: 4 }}>Total Amount</span>
                <span style={{ fontSize: 20, fontWeight: 800, color: 'var(--color-primary-container)', fontVariantNumeric: 'tabular-nums' }}>{formatPHP(bill.total_amount)}</span>
              </div>

              <div style={{
                flex: 1, padding: '14px 16px',
                background: 'var(--color-surface-container-low)',
                borderRadius: 14, border: '1px solid var(--color-surface-container)',
                display: 'flex', flexDirection: 'column', alignItems: 'center',
              }}>
                <span style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--color-secondary)', marginBottom: 6 }}>Paid By</span>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <div style={{
                    width: 24, height: 24, borderRadius: '50%',
                    background: 'var(--color-primary-container)',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    fontSize: 10, fontWeight: 700, color: 'var(--color-on-primary)', flexShrink: 0,
                  }}>
                    {getInitials(bill.payer_name)}
                  </div>
                  <span style={{ fontSize: 14, fontWeight: 600, color: 'var(--color-on-surface)' }}>
                    {bill.paid_by === user?.id ? 'You' : bill.payer_name}
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div className="lem-section" style={{ paddingBottom: 24 }}>
            <p style={{
              fontSize: 11, fontWeight: 700, letterSpacing: '0.1em',
              textTransform: 'uppercase', color: 'var(--color-secondary)', marginBottom: 14,
            }}>
              Split Breakdown
            </p>

            <div className="tdm-member-list">
              {involvedMembers.map((b) => {
                const isSelf = b.user.user_id === user?.id
                return (
                  <div key={b.user.user_id} className="tdm-member-row">
                    <div className={`tdm-member-avatar ${isSelf ? 'tdm-member-avatar--self' : 'tdm-member-avatar--other'}`}>
                      {getInitials(b.user.username)}
                    </div>
                    <div className="tdm-member-info">
                      <p className="tdm-member-name">{isSelf ? 'You' : b.user.username}</p>
                      <p className="tdm-member-role">
                        {b.isPayer
                          ? 'Paid full amount'
                          : isEqualSplit
                            ? `Equal split (${Math.round(100 / totalMembers)}%)`
                            : 'Custom split'}
                      </p>
                    </div>
                    <div className="tdm-member-right">
                      <span className="tdm-member-amount">{formatPHP(b.amount)}</span>
                      {b.isPayer ? (
                        <span className="tdm-payer-badge">
                          <span className="material-symbols-outlined">payments</span>
                          Paid
                        </span>
                      ) : (
                        <button
                          type="button"
                          className={`tdm-settle-chip ${b.isSettled ? 'tdm-settle-chip--settled' : 'tdm-settle-chip--unsettled'}`}
                          onClick={() => handleToggleSettle(b.user.user_id, b.isSettled)}
                          aria-label={b.isSettled ? 'Mark as unsettled' : 'Mark as settled'}
                        >
                          <span className="material-symbols-outlined">
                            {b.isSettled ? 'check_circle' : 'radio_button_unchecked'}
                          </span>
                          {b.isSettled ? 'Settled' : 'Settle'}
                        </button>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        </div>

        <footer className="lem-footer">
          <button
            type="button"
            onClick={() => setShowDeleteConfirm(true)}
            className="lem-btn-cancel"
            style={{ color: 'var(--color-error)', borderColor: 'rgba(220, 38, 38, 0.3)' }}
          >
            <span className="material-symbols-outlined" style={{ fontSize: 16, verticalAlign: 'middle', marginRight: 4 }}>delete</span>
            Delete
          </button>
          <button
            type="button"
            onClick={() => onEdit?.(bill)}
            className="lem-btn-save"
            style={{ background: 'var(--color-surface-container-high)', color: 'var(--color-on-surface)', boxShadow: 'none' }}
          >
            <span className="material-symbols-outlined" style={{ fontSize: 16 }}>edit</span>
            Edit
          </button>
        </footer>
      </div>

      {/* Delete Confirmation Modal */}
      <Modal isOpen={showDeleteConfirm} onClose={() => setShowDeleteConfirm(false)} title="Delete Expense" size="sm">
        <div className="modal-content" style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
          <p style={{ fontSize: '15px', color: 'var(--color-on-surface-variant)' }}>
            Are you sure you want to delete <strong>{bill.title}</strong>? This will remove the expense and all its settlements for everyone in the group.
          </p>
          <div className="modal-actions" style={{ justifyContent: 'flex-end', marginTop: '0px' }}>
            <button
              type="button"
              onClick={handleConfirmDelete}
              className="modal-btn-primary"
              style={{ background: 'var(--color-error)', color: 'var(--color-on-error)', width: '100%' }}
              disabled={isDeleting}
            >
              {isDeleting ? 'Deleting...' : 'Delete'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  )

  return createPortal(content, document.body)
}
