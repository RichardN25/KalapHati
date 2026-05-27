import { createPortal } from 'react-dom'
import { useEffect, useState } from 'react'
import { useAuth } from '../../context/AuthContext'
import { useBills } from '../../context/BillsContext'
import { getInitials, formatPHP, getInviteUrl } from '../../lib/constants'
import Modal from '../ui/Modal'
import QRCode from 'qrcode'

export default function TransactionDetailModal({ isOpen, onClose, bill, members, onEdit, group }) {
  const { user } = useAuth()
  const { removeBill, markSettled, markUnsettled } = useBills()

  // Optimistic local settlement state
  const [localSettlements, setLocalSettlements] = useState({})

  // Delete confirm modal state
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false)
  const [isDeleting, setIsDeleting] = useState(false)
  const [isGeneratingReceipt, setIsGeneratingReceipt] = useState(false)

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

  // Reset deletion states when closed
  useEffect(() => {
    if (!isOpen) {
      setIsDeleting(false)
      setShowDeleteConfirm(false)
    }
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

  async function handleDownloadReceipt() {
    setIsGeneratingReceipt(true)
    try {
      const inviteUrl = group ? getInviteUrl(group.code) : window.location.origin

      // Generate QR code
      const qrDataUrl = await QRCode.toDataURL(inviteUrl, {
        width: 150,
        margin: 1,
        color: {
          dark: '#1c1b1c',
          light: '#f5f2ee',
        },
      })

      // Calculate heights and dimensions
      const itemRowsCount = bill.items && bill.items.length > 0 ? bill.items.length : 1
      const settlementRowsCount = involvedMembers.length
      const width = 500
      const height = 240 + (itemRowsCount * 55) + 120 + (settlementRowsCount * 32) + 260

      const canvas = document.createElement('canvas')
      canvas.width = width
      canvas.height = height
      const ctx = canvas.getContext('2d')

      // 1. Draw realistic crumpled paper background
      ctx.fillStyle = '#f5f2ee'
      ctx.fillRect(0, 0, width, height)

      // Layer 1: Large organic light/dark patches (simulates broad folds catching light)
      for (let i = 0; i < 12; i++) {
        const cx = Math.random() * width
        const cy = Math.random() * height
        const rx = 60 + Math.random() * 180
        const ry = 40 + Math.random() * 140
        const isBright = Math.random() > 0.5
        const patchGrad = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.max(rx, ry))
        if (isBright) {
          patchGrad.addColorStop(0, `rgba(255, 255, 255, ${0.15 + Math.random() * 0.2})`)
          patchGrad.addColorStop(1, 'rgba(255, 255, 255, 0)')
        } else {
          patchGrad.addColorStop(0, `rgba(0, 0, 0, ${0.02 + Math.random() * 0.04})`)
          patchGrad.addColorStop(1, 'rgba(0, 0, 0, 0)')
        }
        ctx.fillStyle = patchGrad
        ctx.beginPath()
        ctx.ellipse(cx, cy, rx, ry, Math.random() * Math.PI, 0, Math.PI * 2)
        ctx.fill()
      }

      // Layer 2: Major crumple folds — curved bezier creases with shadow + highlight pair
      const majorFolds = 10 + Math.floor(Math.random() * 6)
      for (let i = 0; i < majorFolds; i++) {
        const x1 = Math.random() * width
        const y1 = Math.random() * height
        const x2 = Math.random() * width
        const y2 = Math.random() * height
        const cpx1 = x1 + (Math.random() - 0.5) * width * 0.6
        const cpy1 = y1 + (Math.random() - 0.5) * height * 0.4
        const cpx2 = x2 + (Math.random() - 0.5) * width * 0.6
        const cpy2 = y2 + (Math.random() - 0.5) * height * 0.4
        const lw = 0.8 + Math.random() * 2.5

        // Shadow side of the fold
        ctx.beginPath()
        ctx.moveTo(x1, y1)
        ctx.bezierCurveTo(cpx1, cpy1, cpx2, cpy2, x2, y2)
        ctx.strokeStyle = `rgba(0, 0, 0, ${0.03 + Math.random() * 0.04})`
        ctx.lineWidth = lw
        ctx.stroke()

        // Highlight side of the fold (offset slightly)
        const off = 1.0 + Math.random() * 1.5
        ctx.beginPath()
        ctx.moveTo(x1 + off, y1 + off)
        ctx.bezierCurveTo(cpx1 + off, cpy1 + off, cpx2 + off, cpy2 + off, x2 + off, y2 + off)
        ctx.strokeStyle = `rgba(255, 255, 255, ${0.3 + Math.random() * 0.35})`
        ctx.lineWidth = lw * 0.8
        ctx.stroke()
      }

      // Layer 3: Medium wrinkles — shorter, thinner bezier creases
      const mediumWrinkles = 14 + Math.floor(Math.random() * 10)
      for (let i = 0; i < mediumWrinkles; i++) {
        const x1 = Math.random() * width
        const y1 = Math.random() * height
        const len = 40 + Math.random() * 160
        const angle = Math.random() * Math.PI * 2
        const x2 = x1 + Math.cos(angle) * len
        const y2 = y1 + Math.sin(angle) * len
        const cpx = (x1 + x2) / 2 + (Math.random() - 0.5) * 60
        const cpy = (y1 + y2) / 2 + (Math.random() - 0.5) * 60

        ctx.beginPath()
        ctx.moveTo(x1, y1)
        ctx.quadraticCurveTo(cpx, cpy, x2, y2)
        ctx.strokeStyle = `rgba(0, 0, 0, ${0.015 + Math.random() * 0.03})`
        ctx.lineWidth = 0.5 + Math.random() * 1.2
        ctx.stroke()

        ctx.beginPath()
        ctx.moveTo(x1 + 0.8, y1 + 0.8)
        ctx.quadraticCurveTo(cpx + 0.8, cpy + 0.8, x2 + 0.8, y2 + 0.8)
        ctx.strokeStyle = `rgba(255, 255, 255, ${0.2 + Math.random() * 0.25})`
        ctx.lineWidth = 0.4 + Math.random() * 0.8
        ctx.stroke()
      }

      // Layer 4: Fine grain / paper fiber noise
      const grainImageData = ctx.getImageData(0, 0, width, height)
      const pixels = grainImageData.data
      for (let j = 0; j < pixels.length; j += 4) {
        const noise = (Math.random() - 0.5) * 12
        pixels[j] += noise     // R
        pixels[j + 1] += noise // G
        pixels[j + 2] += noise // B
      }
      ctx.putImageData(grainImageData, 0, 0)

      // Layer 5: Soft edge vignette for depth
      const vigGrad = ctx.createRadialGradient(
        width / 2, height / 2, Math.min(width, height) * 0.3,
        width / 2, height / 2, Math.max(width, height) * 0.75
      )
      vigGrad.addColorStop(0, 'rgba(0, 0, 0, 0)')
      vigGrad.addColorStop(1, 'rgba(0, 0, 0, 0.045)')
      ctx.fillStyle = vigGrad
      ctx.fillRect(0, 0, width, height)

      // 2. Jagged torn-off zig-zag pattern on top and bottom cuts
      ctx.fillStyle = '#e2e2e2' // background backing color
      const zigSize = 7
      for (let x = 0; x < width; x += zigSize * 2) {
        // Top edge jagged cutout
        ctx.beginPath()
        ctx.moveTo(x, 0)
        ctx.lineTo(x + zigSize, zigSize)
        ctx.lineTo(x + zigSize * 2, 0)
        ctx.fill()

        // Bottom edge jagged cutout
        ctx.beginPath()
        ctx.moveTo(x, height)
        ctx.lineTo(x + zigSize, height - zigSize)
        ctx.lineTo(x + zigSize * 2, height)
        ctx.fill()
      }

      ctx.fillStyle = '#1c1b1c' // Receipt charcoal ink color

      // Helper function to draw actual dashed line
      function drawDashedLine(y) {
        ctx.beginPath()
        ctx.setLineDash([6, 6])
        ctx.strokeStyle = '#1c1b1c'
        ctx.lineWidth = 2
        ctx.moveTo(32, y)
        ctx.lineTo(width - 32, y)
        ctx.stroke()
        ctx.setLineDash([]) // Reset to solid
      }

      // Title: KALAPHATI
      ctx.font = 'bold 30px "Courier New", Courier, monospace'
      ctx.textAlign = 'center'
      ctx.fillText('KALAPHATI', width / 2, 65)

      ctx.font = 'bold 13px "Courier New", Courier, monospace'
      ctx.fillText('TRANSACTION SUMMARY', width / 2, 88)

      // Header Info
      ctx.textAlign = 'left'
      ctx.font = '15px "Courier New", Courier, monospace'

      const grpName = group ? group.name.toUpperCase() : 'PERSONAL'
      const txName = bill.title.toUpperCase()
      ctx.fillText(`GROUP: ${grpName}`, 32, 125)
      ctx.fillText(`EXPENSE: ${txName}`, 32, 147)
      ctx.fillText(`DATE: ${dateStr}`, 32, 169)
      ctx.fillText(`TIME: ${timeStr.toUpperCase()}`, 32, 191)

      // Separator line
      drawDashedLine(210)

      // Table Header: QTY, ITEM, AMT
      ctx.font = 'bold 15px "Courier New", Courier, monospace'
      ctx.fillText('QTY  ITEM', 32, 230)
      ctx.textAlign = 'right'
      ctx.fillText('AMT', width - 32, 230)
      ctx.textAlign = 'left'

      drawDashedLine(242)

      // Render Items rows
      ctx.font = '15px "Courier New", Courier, monospace'
      let currentY = 265

      if (bill.items && bill.items.length > 0) {
        bill.items.forEach((item) => {
          const qtyStr = '01'
          const itemName = item.name.toUpperCase()
          const itemPriceStr = formatPHP(item.price)

          ctx.fillText(`${qtyStr}  ${itemName.slice(0, 22)}`, 32, currentY)
          ctx.textAlign = 'right'
          ctx.fillText(itemPriceStr, width - 32, currentY)
          ctx.textAlign = 'left'

          const assignedNames = (item.assigned_to || [])
            .map(uid => {
              const m = members.find(mem => mem.user_id === uid)
              return m ? m.username : ''
            })
            .filter(Boolean)
            .join(', ')

          ctx.font = 'italic 12px "Courier New", Courier, monospace'
          ctx.fillStyle = '#6c6c6c'
          ctx.fillText(`     Shares: ${assignedNames || 'Everyone'}`, 32, currentY + 18)

          ctx.fillStyle = '#1c1b1c'
          ctx.font = '15px "Courier New", Courier, monospace'
          currentY += 46
        })
      } else {
        ctx.fillText(`01  ${bill.title.toUpperCase().slice(0, 22)}`, 32, currentY)
        ctx.textAlign = 'right'
        ctx.fillText(formatPHP(bill.total_amount), width - 32, currentY)
        ctx.textAlign = 'left'

        const assignedNames = involvedMembers.map(b => b.user.username).join(', ')
        ctx.font = 'italic 12px "Courier New", Courier, monospace'
        ctx.fillStyle = '#6c6c6c'
        ctx.fillText(`     Shares: ${assignedNames || 'Everyone'}`, 32, currentY + 18)

        ctx.fillStyle = '#1c1b1c'
        ctx.font = '15px "Courier New", Courier, monospace'
        currentY += 46
      }

      // Separator line
      drawDashedLine(currentY)
      currentY += 28

      // Totals
      ctx.font = 'bold 15px "Courier New", Courier, monospace'
      ctx.fillText('ITEM COUNT:', 32, currentY)
      ctx.textAlign = 'right'
      ctx.fillText(`${itemRowsCount}`, width - 32, currentY)
      ctx.textAlign = 'left'
      currentY += 22

      ctx.fillText('TOTAL AMOUNT:', 32, currentY)
      ctx.textAlign = 'right'
      ctx.fillText(formatPHP(bill.total_amount), width - 32, currentY)
      ctx.textAlign = 'left'
      currentY += 22

      ctx.fillText('PAID BY:', 32, currentY)
      ctx.textAlign = 'right'

      const currentUserMember = members.find(m => m.user_id === user?.id)
      const currentUserUsername = currentUserMember ? currentUserMember.username : (user?.username || 'YOU')
      const payerName = (bill.paid_by === user?.id ? currentUserUsername : bill.payer_name).toUpperCase()
      ctx.fillText(payerName, width - 32, currentY)
      ctx.textAlign = 'left'

      currentY += 16
      drawDashedLine(currentY)
      currentY += 34

      // Settlement Status
      ctx.font = 'bold 15px "Courier New", Courier, monospace'
      ctx.fillText('SETTLEMENT STATUS', 32, currentY)
      currentY += 12

      involvedMembers.forEach(b => {
        currentY += 24
        ctx.font = '15px "Courier New", Courier, monospace'
        const name = b.user.username.toUpperCase()
        let status = 'PENDING'
        if (b.isPayer) status = 'PAID (PAYER)'
        else if (b.isSettled) status = 'SETTLED'

        ctx.fillText(name, 32, currentY)
        ctx.textAlign = 'right'
        if (status.startsWith('PAID') || status === 'SETTLED') {
          ctx.fillStyle = '#1b7a2d'
        } else {
          ctx.fillStyle = '#b71c1c'
        }
        ctx.fillText(status, width - 32, currentY)
        ctx.textAlign = 'left'
        ctx.fillStyle = '#1c1b1c'
      })

      currentY += 22
      drawDashedLine(currentY)
      currentY += 34

      ctx.font = 'bold 13px "Courier New", Courier, monospace'
      ctx.textAlign = 'center'
      ctx.fillText('THANK YOU FOR SPLITTING!', width / 2, currentY)
      currentY += 20

      // QR Code
      const qrImg = new Image()
      qrImg.src = qrDataUrl
      await new Promise((resolve) => {
        qrImg.onload = resolve
      })
      ctx.drawImage(qrImg, width / 2 - 65, currentY, 130, 130)
      currentY += 146

      ctx.font = 'bold 11px "Courier New", Courier, monospace'
      ctx.fillText('SCAN TO JOIN THE GROUP', width / 2, currentY)

      ctx.font = '10px "Courier New", Courier, monospace'
      ctx.fillStyle = '#6c6c6c'
      ctx.fillText('kalaphati.vercel.app', width / 2, currentY + 16)

      // Download
      const dataURL = canvas.toDataURL('image/png')
      const link = document.createElement('a')
      const orderNum = bill.id ? bill.id.slice(-4).toUpperCase() : '0001'
      link.download = `Receipt-${bill.title.replace(/\s+/g, '-')}-${orderNum}.png`
      link.href = dataURL
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
    } catch (error) {
      console.error('Error generating receipt:', error)
      alert('Could not generate receipt image.')
    } finally {
      setIsGeneratingReceipt(false)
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
              <span className="material-symbols-outlined">receipt_long</span>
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

        <footer className="lem-footer" style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={() => setShowDeleteConfirm(true)}
            className="lem-btn-cancel"
            style={{ color: 'var(--color-error)', borderColor: 'rgba(220, 38, 38, 0.3)', marginRight: 'auto' }}
          >
            <span className="material-symbols-outlined" style={{ fontSize: 16, verticalAlign: 'middle', marginRight: 4 }}>delete</span>
            Delete
          </button>
          <button
            type="button"
            onClick={handleDownloadReceipt}
            disabled={isGeneratingReceipt}
            className="lem-btn-save"
            style={{
              background: 'rgba(255, 95, 0, 0.08)',
              color: 'var(--color-primary)',
              border: '1px solid rgba(255, 95, 0, 0.2)',
              boxShadow: 'none',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '6px'
            }}
          >
            <span className="material-symbols-outlined" style={{ fontSize: 18 }}>receipt_long</span>
            {isGeneratingReceipt ? 'Generating...' : 'Receipt'}
          </button>
          <button
            type="button"
            onClick={() => onEdit?.(bill)}
            className="lem-btn-save"
            style={{
              background: 'var(--color-surface-container-high)',
              color: 'var(--color-on-surface)',
              boxShadow: 'none',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '6px'
            }}
          >
            <span className="material-symbols-outlined" style={{ fontSize: 18 }}>edit</span>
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
