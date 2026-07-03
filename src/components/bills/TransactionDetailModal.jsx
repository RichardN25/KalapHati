import { createPortal } from 'react-dom'
import { useEffect, useState } from 'react'
import { useAuth } from '../../context/AuthContext'
import { useBills } from '../../context/BillsContext'
import { getInitials, formatPHP, getInviteUrl } from '../../lib/constants'
import Modal from '../ui/Modal'
import ReceiptProgressModal from '../ui/ReceiptProgressModal'
import QRCode from 'qrcode'
import OnboardingTour from '../ui/OnboardingTour'


function cleanUsername(name) {
  if (!name) return ''
  return name.replace(/\s*\((Guest|Dummy)\)\s*$/i, '')
}

export default function TransactionDetailModal({ isOpen, onClose, bill, members, onEdit, group, skipBackdrop, animationType }) {
  const { user, updateOnboardingStatus } = useAuth()
  const { removeBill, markSettled, markUnsettled } = useBills()

  // Optimistic local settlement state
  const [localSettlements, setLocalSettlements] = useState({})

  // Delete confirm modal state
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false)
  const [isDeleting, setIsDeleting] = useState(false)
  const [isGeneratingReceipt, setIsGeneratingReceipt] = useState(false)
  const [receiptProgress, setReceiptProgress] = useState(0)
  const [receiptProgressText, setReceiptProgressText] = useState('')
  const [showTour, setShowTour] = useState(false)

  useEffect(() => {
    if (!isOpen) {
      setShowTour(false)
      return
    }

    const tourCompleted = user.onboarding_status?.tdm_tour_completed
    if (!tourCompleted) {
      const timer = setTimeout(() => {
        setShowTour(true)
      }, 800)
      return () => clearTimeout(timer)
    }
  }, [isOpen, user])

  const tourSteps = [
    {
      targetSelector: '#tour-tdm-settlements',
      title: 'Settlements Breakdown 🤝',
      content: 'Here you can see who owes what. Non-payers can click their status chip to toggle it between "Settle" and "Settled" once they have paid back the payer.'
    },
    {
      targetSelector: '#tour-tdm-receipt-btn',
      title: 'Transaction Receipt 🧾',
      content: 'Click here to generate a premium digital receipt image containing a breakdown, settlement summary, and a QR code invite link to share with your friends!'
    }
  ]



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
    setReceiptProgress(10)
    setReceiptProgressText('Initializing transaction receipt...')
    const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

    try {
      await sleep(250)
      const inviteUrl = group ? getInviteUrl(group.code) : window.location.origin

      setReceiptProgress(30)
      setReceiptProgressText('Generating secure join QR code...')
      await sleep(250)

      // Generate QR code
      const qrDataUrl = await QRCode.toDataURL(inviteUrl, {
        width: 150,
        margin: 1,
        color: {
          dark: '#1c1b1c',
          light: '#ffffff',
        },
      })

      setReceiptProgress(60)
      setReceiptProgressText('Formatting bill items & split ledger...')
      await sleep(250)

      // Group settlements
      const listMembers = involvedMembers.filter(b => !b.isPayer)

      // Calculate sizes dynamically
      const itemRowsCount = bill.items && bill.items.length > 0 ? bill.items.length : 1

      const y = 32
      const ticketTopHeight = 190
      const yNotch = y + ticketTopHeight

      // Let's compute settlementBoxHeight dynamically based on the number of members listed vertically
      const settlementBoxHeight = 100 + (Math.max(listMembers.length, 1) * 24)

      let calcY = yNotch + 40
      calcY += 50 // Meta details (Amount, Group)
      calcY += (itemRowsCount * 46) + 12 // Items list
      calcY += settlementBoxHeight + 16 // Settlement box
      calcY += 24 + 145 + 20 + 55 // QR Section (made bottom part longer)

      const ticketHeight = calcY - y
      const canvasWidth = 600
      const canvasHeight = ticketHeight + 64

      const scale = 2
      const canvas = document.createElement('canvas')
      canvas.width = canvasWidth * scale
      canvas.height = canvasHeight * scale
      const ctx = canvas.getContext('2d')
      ctx.scale(scale, scale)

      // Helper function to draw rounded rectangles
      function drawRoundedRect(ctx, x, y, width, height, radius) {
        ctx.beginPath()
        ctx.moveTo(x + radius, y)
        ctx.lineTo(x + width - radius, y)
        ctx.quadraticCurveTo(x + width, y, x + width, y + radius)
        ctx.lineTo(x + width, y + height - radius)
        ctx.quadraticCurveTo(x + width, y + height, x + width - radius, y + height)
        ctx.lineTo(x + radius, y + height)
        ctx.quadraticCurveTo(x, y + height, x, y + height - radius)
        ctx.lineTo(x, y + radius)
        ctx.quadraticCurveTo(x, y, x + radius, y)
        ctx.closePath()
      }

      // 1. Draw beautiful linear peach/white brand gradient background
      const bgGrad = ctx.createLinearGradient(0, 0, canvasWidth, canvasHeight)
      bgGrad.addColorStop(0, '#fdfcfb')
      bgGrad.addColorStop(1, '#fff1eb')
      ctx.fillStyle = bgGrad
      ctx.fillRect(0, 0, canvasWidth, canvasHeight)

      // 2. Draw modern Ticket Card shape with left/right circular cutouts
      const x = 32
      const w = 536
      const h = ticketHeight
      const r = 24
      const notchRadius = 14

      // Draw shadow first
      ctx.fillStyle = '#ffffff'
      ctx.shadowColor = 'rgba(166, 59, 0, 0.08)'
      ctx.shadowBlur = 28
      ctx.shadowOffsetY = 12

      // Path with notches
      ctx.beginPath()
      ctx.moveTo(x + r, y)
      ctx.lineTo(x + w - r, y)
      ctx.quadraticCurveTo(x + w, y, x + w, y + r)
      ctx.lineTo(x + w, yNotch - notchRadius)
      ctx.arc(x + w, yNotch, notchRadius, -Math.PI / 2, Math.PI / 2, true)
      ctx.lineTo(x + w, y + h - r)
      ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h)
      ctx.lineTo(x + r, y + h)
      ctx.quadraticCurveTo(x, y + h, x, y + h - r)
      ctx.lineTo(x, yNotch + notchRadius)
      ctx.arc(x, yNotch, notchRadius, Math.PI / 2, -Math.PI / 2, true)
      ctx.lineTo(x, y + r)
      ctx.quadraticCurveTo(x, y, x + r, y)
      ctx.closePath()
      ctx.fill()

      // Turn off shadow for content
      ctx.shadowColor = 'transparent'
      ctx.shadowBlur = 0
      ctx.shadowOffsetY = 0

      // 3. Draw Ticket Top Content
      // Orange rounded icon box
      ctx.fillStyle = '#ff5f00'
      const iconX = 300 - 27
      const iconY = y + 24
      drawRoundedRect(ctx, iconX, iconY, 54, 54, 14)
      ctx.fill()

      // Vector receipt/bill icon inside orange square (exact receipt_long style to match Recent Activity)
      ctx.strokeStyle = '#ffffff'
      ctx.lineWidth = 3
      ctx.lineCap = 'round'
      ctx.lineJoin = 'round'

      // 1. Draw main paper sheet
      ctx.beginPath()
      // Jagged top edge
      ctx.moveTo(288, 71)
      ctx.lineTo(292, 67)
      ctx.lineTo(296, 71)
      ctx.lineTo(300, 67)
      ctx.lineTo(304, 71)
      ctx.lineTo(308, 67)
      ctx.lineTo(312, 71)
      // Right edge down to the roll
      ctx.lineTo(312, 91)
      // Left edge down to the roll
      ctx.moveTo(288, 71)
      ctx.lineTo(288, 91)
      ctx.stroke()

      // 2. Draw bottom roll/fold
      ctx.beginPath()
      ctx.moveTo(288, 91)
      ctx.lineTo(308, 91)
      ctx.arcTo(312, 91, 312, 95, 4)
      ctx.arcTo(312, 99, 308, 99, 4)
      ctx.lineTo(288, 99)
      ctx.arcTo(284, 99, 284, 95, 4)
      ctx.arcTo(284, 91, 288, 91, 4)
      ctx.closePath()
      ctx.stroke()

      // 3. Draw checklist items (horizontal lines with dots on the right)
      ctx.lineWidth = 2.5
      ctx.beginPath()
      // Top row
      ctx.moveTo(293, 76)
      ctx.lineTo(303, 76)
      ctx.moveTo(307, 76)
      ctx.lineTo(308, 76)

      // Middle row
      ctx.moveTo(293, 82)
      ctx.lineTo(303, 82)
      ctx.moveTo(307, 82)
      ctx.lineTo(308, 82)

      // Bottom row
      ctx.moveTo(293, 88)
      ctx.lineTo(303, 88)
      ctx.moveTo(307, 88)
      ctx.lineTo(308, 88)
      ctx.stroke()

      // Transaction Name bold title on top
      const titleText = bill.title || 'Unnamed Expense'
      const truncatedTitle = titleText.length > 25 ? titleText.slice(0, 23) + '...' : titleText
      ctx.font = '700 24px "Manrope", "Inter", "Segoe UI", sans-serif'
      ctx.fillStyle = '#1b1c1c'
      ctx.textAlign = 'center'
      ctx.fillText(truncatedTitle, 300, y + 115)

      // Date and Time (placed beautifully below transaction title with no labels)
      const dateObj = new Date(bill.created_at)
      const dateOptions = { day: '2-digit', month: 'short', year: 'numeric' }
      const formattedDate = dateObj.toLocaleDateString('en-US', dateOptions)
      const formattedTime = dateObj.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false })
      const dateTimeText = `${formattedDate} • ${formattedTime}`

      ctx.font = '500 13px "Inter", "Segoe UI", sans-serif'
      ctx.fillStyle = '#5f5e5f'
      ctx.textAlign = 'center'
      ctx.fillText(dateTimeText, 300, y + 138)

      // 4. Perforated line at notches
      ctx.beginPath()
      ctx.setLineDash([4, 6])
      ctx.strokeStyle = '#e4dfe0'
      ctx.lineWidth = 2
      ctx.moveTo(x + notchRadius + 6, yNotch)
      ctx.lineTo(x + w - notchRadius - 6, yNotch)
      ctx.stroke()
      ctx.setLineDash([])

      // 5. Transaction details (Meta Section)
      let currentY = yNotch + 36

      // Group Name (Aligned to Left)
      ctx.font = '700 10px "Inter", "Segoe UI", sans-serif'
      ctx.fillStyle = '#939495'
      ctx.textAlign = 'left'
      ctx.fillText('GROUP', x + 36, currentY)

      ctx.font = '700 14px "Inter", "Segoe UI", sans-serif'
      ctx.fillStyle = '#1b1c1c'
      const groupNameText = group?.name || 'Unknown Group'
      const truncatedGroupName = groupNameText.length > 20 ? groupNameText.slice(0, 18) + '...' : groupNameText
      ctx.fillText(truncatedGroupName, x + 36, currentY + 20)

      // Group Code (Aligned to Right, replacing Total Amount)
      ctx.font = '700 10px "Inter", "Segoe UI", sans-serif'
      ctx.fillStyle = '#939495'
      ctx.textAlign = 'right'
      ctx.fillText('GROUP CODE', x + w - 36, currentY)

      ctx.font = '700 16px "Inter", "Segoe UI", sans-serif'
      ctx.fillStyle = '#ff5f00'
      ctx.fillText(group?.code || '000000', x + w - 36, currentY + 20)



      // 6. Items list Section
      currentY += 50
      ctx.font = '700 10px "Inter", "Segoe UI", sans-serif'
      ctx.fillStyle = '#939495'
      ctx.textAlign = 'left'
      ctx.fillText('ITEMS & SHARES', x + 36, currentY)

      const totalMembers = members.length
      currentY += 12

      if (bill.items && bill.items.length > 0) {
        bill.items.forEach((item) => {
          currentY += 18
          // Item Name
          ctx.font = '600 13px "Inter", "Segoe UI", sans-serif'
          ctx.fillStyle = '#1b1c1c'
          ctx.textAlign = 'left'
          ctx.fillText(item.name.toUpperCase().slice(0, 32), x + 36, currentY)

          // Item Price
          ctx.font = '700 13px "Inter", "Segoe UI", sans-serif'
          ctx.textAlign = 'right'
          ctx.fillText(formatPHP(item.price), x + w - 36, currentY)

          // Item Shares
          const assignedNames = (item.assigned_to || [])
            .map(uid => {
              const m = members.find(mem => mem.user_id === uid)
              return m ? cleanUsername(m.username) : ''
            })
            .filter(Boolean)

          let sharedText = ''
          if (assignedNames.length === 0 || assignedNames.length === totalMembers) {
            sharedText = 'Shared by Everyone'
          } else {
            sharedText = `Shared by ${assignedNames.join(', ')}`
          }

          ctx.font = '500 11px "Inter", "Segoe UI", sans-serif'
          ctx.fillStyle = '#71717a'
          ctx.textAlign = 'left'
          ctx.fillText(sharedText, x + 36, currentY + 16)

          currentY += 28
        })
      } else {
        currentY += 18
        // Single Item
        ctx.font = '600 13px "Inter", "Segoe UI", sans-serif'
        ctx.fillStyle = '#1b1c1c'
        ctx.textAlign = 'left'
        ctx.fillText(bill.title.toUpperCase().slice(0, 32), x + 36, currentY)

        ctx.font = '700 13px "Inter", "Segoe UI", sans-serif'
        ctx.textAlign = 'right'
        ctx.fillText(formatPHP(bill.total_amount), x + w - 36, currentY)

        ctx.font = '500 11px "Inter", "Segoe UI", sans-serif'
        ctx.fillStyle = '#71717a'
        ctx.textAlign = 'left'
        ctx.fillText('Shared by Everyone', x + 36, currentY + 16)

        currentY += 28
      }

      // 7. Payment Box (Card style)
      currentY += 12
      const boxX = x + 36
      const boxY = currentY
      const boxW = w - 72
      const boxH = settlementBoxHeight

      // Soft card background
      ctx.fillStyle = '#fbfbfb'
      ctx.strokeStyle = '#e4e2e2'
      ctx.lineWidth = 1
      drawRoundedRect(ctx, boxX, boxY, boxW, boxH, 16)
      ctx.fill()
      ctx.stroke()

      // Paid By icon indicator
      ctx.fillStyle = 'rgba(255, 95, 0, 0.08)'
      drawRoundedRect(ctx, boxX + 16, boxY + 16, 32, 32, 8)
      ctx.fill()

      ctx.fillStyle = '#ff5f00'
      ctx.font = 'bold 12px "Courier New"'
      ctx.textAlign = 'center'
      ctx.fillText('₱', boxX + 32, boxY + 36)
      ctx.textAlign = 'left'

      // Payer details
      const currentUserMember = members.find(m => m.user_id === user?.id)
      const currentUserUsername = currentUserMember ? cleanUsername(currentUserMember.username) : (cleanUsername(user?.username) || 'YOU')
      const payerName = cleanUsername(bill.paid_by === user?.id ? currentUserUsername : bill.payer_name).toUpperCase()

      ctx.font = '700 9px "Inter", "Segoe UI", sans-serif'
      ctx.fillStyle = '#939495'
      ctx.fillText('PAID BY', boxX + 60, boxY + 27)
      ctx.font = '700 13px "Inter", "Segoe UI", sans-serif'
      ctx.fillStyle = '#1b1c1c'
      ctx.fillText(payerName, boxX + 60, boxY + 43)

      ctx.textAlign = 'right'
      ctx.font = '700 14px "Inter", "Segoe UI", sans-serif'
      ctx.fillStyle = '#ff5f00'
      ctx.fillText(formatPHP(bill.total_amount), boxX + boxW - 16, boxY + 35)
      ctx.textAlign = 'left'

      // Card divider
      ctx.beginPath()
      ctx.strokeStyle = '#f0efef'
      ctx.moveTo(boxX + 16, boxY + 60)
      ctx.lineTo(boxX + boxW - 16, boxY + 60)
      ctx.stroke()

      // Settled / Debt List
      ctx.font = '700 8px "Inter", "Segoe UI", sans-serif'
      ctx.fillStyle = '#939495'
      ctx.fillText('MEMBER', boxX + 16, boxY + 78)

      ctx.textAlign = 'right'
      ctx.font = '700 8px "Inter", "Segoe UI", sans-serif'
      ctx.fillStyle = '#939495'
      ctx.fillText('DEBT AMOUNT', boxX + boxW - 16, boxY + 78)

      ctx.font = '600 12px "Inter", "Segoe UI", sans-serif'
      if (listMembers.length === 0) {
        ctx.textAlign = 'left'
        ctx.fillStyle = '#16a34a'
        ctx.fillText('No other members', boxX + 16, boxY + 102)
      } else {
        listMembers.forEach((m, idx) => {
          const rowY = boxY + 102 + (idx * 24)

          // Draw member name
          ctx.textAlign = 'left'
          ctx.fillStyle = '#1b1c1c'
          ctx.fillText(cleanUsername(m.user.username), boxX + 16, rowY)

          // Draw debt amount
          ctx.textAlign = 'right'
          if (m.isSettled) {
            ctx.fillStyle = '#16a34a' // Green color for settled
            ctx.fillText(formatPHP(0), boxX + boxW - 16, rowY)
          } else {
            ctx.fillStyle = '#ba1a1a' // Red color for outstanding debt
            ctx.fillText(formatPHP(m.amount), boxX + boxW - 16, rowY)
          }
        })
      }
      ctx.textAlign = 'left'

      // 8. Bottom horizontal perforated line
      currentY += boxH + 16
      ctx.beginPath()
      ctx.setLineDash([4, 6])
      ctx.strokeStyle = '#e4dfe0'
      ctx.lineWidth = 2
      ctx.moveTo(x + 12, currentY)
      ctx.lineTo(x + w - 12, currentY)
      ctx.stroke()
      ctx.setLineDash([])

      setReceiptProgress(85)
      setReceiptProgressText('Rendering high-res ticket canvas...')
      await sleep(250)

      // 9. Centered QR Code
      currentY += 24
      const qrImg = new Image()
      qrImg.src = qrDataUrl
      await new Promise((resolve) => {
        qrImg.onload = resolve
      })
      ctx.drawImage(qrImg, 300 - 65, currentY, 130, 130)

      // QR Code Instructions
      currentY += 145
      ctx.font = '700 10px "Inter", "Segoe UI", sans-serif'
      ctx.fillStyle = '#939495'
      ctx.textAlign = 'center'
      ctx.fillText('SCAN TO JOIN THE GROUP', 300, currentY)

      ctx.font = '600 11px "Inter", "Segoe UI", sans-serif'
      ctx.fillStyle = '#ff5f00'
      ctx.fillText('kalaphati.vercel.app', 300, currentY + 18)

      // 10. Draw bottom wavy scallops visual cutout
      ctx.fillStyle = '#fff1eb'
      const scallopRadius = 14
      const numScallops = 19
      const scallopSpacing = w / numScallops // 536 / 19 = 28.21
      const bottomY = y + ticketHeight
      for (let i = 0; i < numScallops; i++) {
        const sx = x + (i * scallopSpacing) + (scallopSpacing / 2)
        ctx.beginPath()
        ctx.arc(sx, bottomY, scallopRadius, 0, Math.PI, true)
        ctx.fill()
      }

      setReceiptProgress(95)
      setReceiptProgressText('Assembling high-res render canvas...')
      await sleep(200)

      // Trigger download
      const dataURL = canvas.toDataURL('image/png')
      const link = document.createElement('a')
      const orderNum = bill.id ? bill.id.slice(-4).toUpperCase() : '0001'
      link.download = `Receipt-${bill.title.replace(/\s+/g, '-')}-${orderNum}.png`
      link.href = dataURL
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)

      setReceiptProgress(100)
      setReceiptProgressText('Transaction receipt downloaded successfully!')
      await sleep(1000)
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

  const panelClass = animationType === 'forward'
    ? 'lem-transition-forward'
    : animationType === 'backward'
    ? 'lem-transition-backward'
    : ''

  // Render
  const content = (
    <div className="modal-overlay" role="dialog" aria-modal="true" aria-label="Transaction Details">
      <div className={`modal-backdrop ${skipBackdrop ? 'skip-animation' : ''}`} onClick={() => !showDeleteConfirm && onClose()} />

      <div className={`lem-panel ${panelClass}`}>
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
                    {getInitials(cleanUsername(bill.payer_name))}
                  </div>
                  <span style={{ fontSize: 14, fontWeight: 600, color: 'var(--color-on-surface)' }}>
                    {bill.paid_by === user?.id ? 'You' : cleanUsername(bill.payer_name)}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Itemized Details */}
          <div className="lem-section" style={{ borderBottom: '1px solid var(--color-surface-container)', paddingBottom: 20 }}>
            <p style={{
              fontSize: 11, fontWeight: 700, letterSpacing: '0.1em',
              textTransform: 'uppercase', color: 'var(--color-secondary)', marginBottom: 14,
            }}>
              Itemized Details
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {bill.items.map((item, idx) => {
                const itemAssignees = item.assigned_to?.map(uid => members.find(m => m.user_id === uid)).filter(Boolean) || []
                return (
                  <div key={idx} style={{
                    display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                    padding: '10px 14px', background: 'var(--color-surface-container-lowest)',
                    borderRadius: 12, border: '1px solid var(--color-surface-container-low)'
                  }}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                      <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--color-on-surface)' }}>
                        {item.name}
                      </span>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <span style={{ fontSize: 10, color: 'var(--color-secondary)' }}>Split with:</span>
                        <div style={{ display: 'flex', alignItems: 'center' }}>
                          {itemAssignees.map((m, sIdx) => (
                            <div
                              key={m.user_id}
                              style={{
                                width: 18,
                                height: 18,
                                borderRadius: '50%',
                                background: m.user_id === user?.id ? 'var(--color-primary-container)' : 'var(--color-surface-container-highest)',
                                color: m.user_id === user?.id ? 'var(--color-on-primary)' : 'var(--color-secondary)',
                                border: '1px solid var(--color-surface-container-lowest)',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                fontSize: 8,
                                fontWeight: 700,
                                marginLeft: sIdx === 0 ? 0 : -6,
                                zIndex: 10 - sIdx,
                                position: 'relative'
                              }}
                              title={cleanUsername(m.username)}
                            >
                              {getInitials(cleanUsername(m.username))}
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                    <span style={{ fontSize: 14, fontWeight: 700, color: 'var(--color-on-surface)', fontVariantNumeric: 'tabular-nums' }}>
                      {formatPHP(item.price)}
                    </span>
                  </div>
                )
              })}
            </div>
          </div>

          <div className="lem-section" style={{ paddingBottom: 24 }}>
            <p style={{
              fontSize: 11, fontWeight: 700, letterSpacing: '0.1em',
              textTransform: 'uppercase', color: 'var(--color-secondary)', marginBottom: 14,
            }}>
              Split Breakdown
            </p>

            <div className="tdm-member-list" id="tour-tdm-settlements">
              {involvedMembers.map((b) => {
                const isSelf = b.user.user_id === user?.id
                return (
                  <div key={b.user.user_id} className="tdm-member-row">
                    <div
                      className={`tdm-member-avatar ${isSelf ? 'tdm-member-avatar--self' : 'tdm-member-avatar--other'}`}
                      style={b.user.is_offline ? {
                        backgroundColor: 'var(--color-surface-container-high)',
                        color: 'var(--color-secondary)',
                        border: '1px dashed var(--color-outline-variant)'
                      } : {}}
                    >
                      {getInitials(cleanUsername(b.user.username))}
                    </div>
                    <div className="tdm-member-info">
                      <p className="tdm-member-name">
                        {isSelf ? 'You' : cleanUsername(b.user.username)}
                        {b.user.is_offline && (
                          <span style={{
                            fontSize: '9px',
                            color: 'var(--color-secondary)',
                            marginLeft: '6px',
                            background: 'var(--color-surface-container-high)',
                            padding: '2px 6px',
                            borderRadius: '4px',
                            fontWeight: 500,
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '3px'
                          }}>
                            <span className="material-symbols-outlined" style={{ fontSize: '10px' }}>person_off</span>
                            Dummy
                          </span>
                        )}
                      </p>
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

        <footer className="lem-footer" style={{ display: 'flex', gap: '12px', flexWrap: 'nowrap', width: '100%' }}>
          <button
            type="button"
            onClick={() => setShowDeleteConfirm(true)}
            className="lem-btn-cancel"
            style={{
              flex: '0 0 calc(20% - 8px)',
              color: 'var(--color-error)',
              borderColor: 'rgba(220, 38, 38, 0.3)',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '6px',
              padding: '13px 4px',
              overflow: 'hidden',
              whiteSpace: 'nowrap'
            }}
          >
            <span className="material-symbols-outlined" style={{ fontSize: 18 }}>delete</span>
            <span className="hidden sm:inline">Delete</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadReceipt}
            disabled={isGeneratingReceipt}
            className="lem-btn-save"
            id="tour-tdm-receipt-btn"
            style={{
              flex: '0 0 calc(60% - 8px)',
              background: 'rgba(255, 95, 0, 0.08)',
              color: 'var(--color-primary)',
              border: '1px solid rgba(255, 95, 0, 0.2)',
              boxShadow: 'none',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '6px',
              padding: '13px 8px',
              overflow: 'hidden',
              whiteSpace: 'nowrap'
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
              flex: '0 0 calc(20% - 8px)',
              background: 'var(--color-surface-container-high)',
              color: 'var(--color-on-surface)',
              boxShadow: 'none',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '6px',
              padding: '13px 4px',
              overflow: 'hidden',
              whiteSpace: 'nowrap'
            }}
          >
            <span className="material-symbols-outlined" style={{ fontSize: 18 }}>edit</span>
            <span className="hidden sm:inline">Edit</span>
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

      {/* Receipt Generation Progress HUD */}
      <ReceiptProgressModal
        isOpen={isGeneratingReceipt}
        progress={receiptProgress}
        statusText={receiptProgressText}
      />
      {showTour && (
        <OnboardingTour
          steps={tourSteps}
          onComplete={() => {
            if (user?.id) {
              updateOnboardingStatus('tdm_tour_completed', true)
            }
            setShowTour(false)
          }}
          onSkip={() => {
            if (user?.id) {
              updateOnboardingStatus('tdm_tour_completed', true)
            }
            setShowTour(false)
          }}
        />
      )}
    </div>
  )

  return createPortal(content, document.body)
}
