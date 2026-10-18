import { useEffect, useState, useCallback } from 'react'
import { createPortal } from 'react-dom'
import { useParams, useNavigate, Link } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import { useGroups } from '../../context/GroupsContext'
import { formatPHP, getInitials, GROUP_ICONS, truncate, getInviteUrl } from '../../lib/constants'
import * as db from '../../lib/supabase'
import ShareGroupModal from '../../components/groups/ShareGroupModal'
import ActivityLogModal from '../../components/groups/ActivityLogModal'
import { useBills } from '../../context/BillsContext'
import LogExpenseModal from '../../components/bills/LogExpenseModal'
import TransactionDetailModal from '../../components/bills/TransactionDetailModal'
import ReceiptScannerModal from '../../components/bills/ReceiptScannerModal'
import Modal from '../../components/ui/Modal'
import ReceiptProgressModal from '../../components/ui/ReceiptProgressModal'
import QRCode from 'qrcode'
import OnboardingTour from '../../components/ui/OnboardingTour'

// Global cache for instant navigation between groups (SWR pattern)
const groupDataCache = {
  members: {},
  balances: {},
}

export function cleanUsername(name) {
  if (!name) return ''
  return name.replace(/\s*\((Guest|Dummy)\)\s*$/i, '')
}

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
  const { user, updateOnboardingStatus } = useAuth()
  const { groups, removeMember, deleteGroup, leaveGroup, favorites, toggleFavorite } = useGroups()
  const isFav = favorites?.includes(groupId)
  const { bills, fetchBills, fetchGroupBalances } = useBills()
  const navigate = useNavigate()

  const [group, setGroup] = useState(() => groups.find((g) => g.id === groupId) || null)
  const [members, setMembers] = useState(() => groupDataCache.members[groupId] || [])
  const [localGroupBalances, setLocalGroupBalances] = useState(() => groupDataCache.balances[groupId] || [])
  const [loading, setLoading] = useState(() => !groups.some((g) => g.id === groupId))
  
  // If we already have cached members and balances, dataLoading is false
  const [dataLoading, setDataLoading] = useState(() => !(groupDataCache.members[groupId] && groupDataCache.balances[groupId]))
  
  const [showShare, setShowShare] = useState(false)
  const [removingId, setRemovingId] = useState(null)
  const [showLogExpense, setShowLogExpense] = useState(false)
  const [showGroupScanner, setShowGroupScanner] = useState(false)
  const [prefilledReceiptData, setPrefilledReceiptData] = useState(null)
  const [selectedBill, setSelectedBill] = useState(null)
  const [billToEdit, setBillToEdit] = useState(null)
  const [isSwitchingModal, setIsSwitchingModal] = useState(false)
  const [transitionDirection, setTransitionDirection] = useState('forward') // 'forward' | 'backward'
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

  const [editForm, setEditForm] = useState({ name: '', pin: '', icon: '', iconColor: '' })
  const [showMembersTour, setShowMembersTour] = useState(false)
  const [showReceiptTour, setShowReceiptTour] = useState(false)

  // 1. Members Tour (Invite & Add Person) - triggers on first load
  useEffect(() => {
    if (loading || !group || !user?.id) return

    const tourCompleted = user.onboarding_status?.gdp_members_tour_completed
    if (!tourCompleted) {
      const timer = setTimeout(() => {
        setShowMembersTour(true)
      }, 1000)
      return () => clearTimeout(timer)
    }
  }, [loading, group, user?.id, user?.onboarding_status?.gdp_members_tour_completed])

  // 2. Receipt / Transaction Tour - triggers once there are transactions, and members tour is completed/not showing
  useEffect(() => {
    if (loading || !group || !user?.id || showMembersTour) return

    // Ensure the first tour is completed before showing receipt tour
    const membersTourCompleted = user.onboarding_status?.gdp_members_tour_completed
    if (!membersTourCompleted) return

    const hasGroupBills = bills && bills.some((b) => b.group_id === groupId)
    if (hasGroupBills) {
      const tourCompleted = user.onboarding_status?.gdp_receipt_tour_completed
      if (!tourCompleted) {
        const timer = setTimeout(() => {
          setShowReceiptTour(true)
        }, 1000)
        return () => clearTimeout(timer)
      }
    }
  }, [loading, group, user?.id, bills, groupId, showMembersTour, user?.onboarding_status?.gdp_receipt_tour_completed, user?.onboarding_status?.gdp_members_tour_completed])

  const membersTourSteps = [
    {
      targetSelector: '#tour-gdp-invite-btn',
      title: 'Invite Your Friends 🔗',
      content: 'Use this button to copy the group invite link/code/QR code. Send it to your friends so they can join this group and view transactions.'
    },
    {
      targetSelector: '#tour-gdp-add-person-btn',
      title: 'Add Offline Members 👤',
      content: 'Use this button to create custom offline/dummy members. You can split bills with them even if they don\'t have a registered account yet!'
    },
    {
      targetSelector: '#tour-gdp-log-expense-btn',
      title: 'Log Shared Expense ➕',
      content: 'Ready to split a bill? Click this button to log a new transaction, input amount, and select splits among group members.'
    }
  ]

  const receiptTourSteps = [
    {
      targetSelector: '#tour-gdp-first-expense',
      title: 'Manage Settlements 🤝',
      content: 'Click on any logged transaction to view itemized breakdowns, change settlement statuses, and download receipts!'
    },
    {
      targetSelector: '#tour-gdp-receipt-btn',
      title: 'Generate Group Receipt 🧾',
      content: 'Now that you have logged expenses, you can generate and download a master balance receipt showing all group debt breakdowns and settlement summaries!'
    }
  ]

  const [savingEdit, setSavingEdit] = useState(false)
  const [heartAnimating, setHeartAnimating] = useState(false)
  const [showLogs, setShowLogs] = useState(false)
  const [toast, setToast] = useState({ show: false, message: '', type: 'info' })

  // Auto-dismiss toast
  useEffect(() => {
    if (toast.show) {
      const timer = setTimeout(() => {
        setToast((prev) => ({ ...prev, show: false }))
      }, 3000)
      return () => clearTimeout(timer)
    }
  }, [toast.show])

  // Receipt generation states
  const [isGeneratingReceipt, setIsGeneratingReceipt] = useState(false)
  const [receiptProgress, setReceiptProgress] = useState(0)
  const [receiptProgressText, setReceiptProgressText] = useState('')


  const isOwner = group?.owner_id === user?.id

  // Load group + members
  const loadData = useCallback(async (showLoadingSpinner = false) => {
    const hasCache = !!(groupDataCache.members[groupId] && groupDataCache.balances[groupId])
    if (showLoadingSpinner && !hasCache) setLoading(true)
    if (!hasCache) setDataLoading(true)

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
      groupDataCache.members[groupId] = memberList

      if (user?.id) {
        const isStillMember = memberList.some((m) => m.user_id === user.id)
        if (!isStillMember) {
          setShowRemovedModal(true)
        }
      }

      await fetchBills(groupId)
      const { data: bals } = await db.getGroupBalances(groupId)
      const balancesList = bals || []
      setLocalGroupBalances(balancesList)
      groupDataCache.balances[groupId] = balancesList
      fetchGroupBalances(groupId)
    } finally {
      if (showLoadingSpinner) setLoading(false)
      setDataLoading(false)
    }
  }, [groupId, navigate, fetchBills, fetchGroupBalances, user?.id])

  // Load group + members on mount/groupId change
  useEffect(() => {
    const cachedGroup = groups.find((g) => g.id === groupId) || null
    setGroup(cachedGroup)
    
    // Check our cache for instant rendering
    const cachedMembers = groupDataCache.members[groupId]
    const cachedBalances = groupDataCache.balances[groupId]
    
    if (cachedMembers && cachedBalances) {
      setMembers(cachedMembers)
      setLocalGroupBalances(cachedBalances)
      setDataLoading(false)
    } else {
      setMembers([])
      setLocalGroupBalances([])
      setDataLoading(true)
    }
    
    setSelectedMemberId(null)
    setActivityPage(1)

    if (cachedGroup) {
      setLoading(false)
      loadData(false) // load silently in the background
    } else {
      setLoading(true)
      loadData(true) // show full loading spinner
    }
  }, [groupId, loadData, groups])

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

      await db.logActivity({
        group_id: groupId,
        user_id: user?.id,
        action_type: 'MEMBER_JOIN',
        description: `${user?.username || 'Someone'} added ${newPersonName} to the group`
      })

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

  async function handleDownloadBalancesReceipt() {
    setIsGeneratingReceipt(true)
    setReceiptProgress(10)
    setReceiptProgressText('Initializing balances receipt...')
    const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

    try {
      await sleep(250)
      const activeDebts = localGroupBalances.filter(b => b.amount > 0)
      const inviteUrl = getInviteUrl(group.code)

      setReceiptProgress(30)
      setReceiptProgressText('Loading group brand assets...')
      await sleep(250)

      // Load groups.svg icon
      const iconImg = new Image()
      iconImg.src = '/groups.svg'
      await new Promise((resolve) => {
        iconImg.onload = resolve
        iconImg.onerror = () => {
          console.warn('Could not load groups.svg, using vector fallback')
          resolve()
        }
      })

      setReceiptProgress(55)
      setReceiptProgressText('Formatting active member ledger balances...')
      await sleep(250)

      // Calculate ticket sizes dynamically
      const rowHeight = 32
      const listHeight = activeDebts.length > 0 ? activeDebts.length * rowHeight : 70
      const settlementBoxHeight = 80 + listHeight

      const y = 32
      const ticketTopHeight = 190
      const yNotch = y + ticketTopHeight

      let calcY = yNotch + 40
      calcY += 50 + 50 // Meta details
      calcY += settlementBoxHeight + 16 // Balances ledger box
      calcY += 24 + 145 + 20 + 26 // QR Section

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

      // 1. Draw peach/white gradient background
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

      // Draw shadow
      ctx.fillStyle = '#ffffff'
      ctx.shadowColor = 'rgba(166, 59, 0, 0.08)'
      ctx.shadowBlur = 28
      ctx.shadowOffsetY = 12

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

      if (iconImg.complete && iconImg.naturalWidth > 0) {
        ctx.drawImage(iconImg, iconX + 11, iconY + 11, 32, 32)
      } else {
        // Vector group icon inside orange square (silhouette of people) - Fallback
        ctx.strokeStyle = '#ffffff'
        ctx.lineWidth = 3
        ctx.lineCap = 'round'
        ctx.lineJoin = 'round'

        // Draw 3 people silhouette:
        // Left person
        ctx.beginPath()
        ctx.arc(290, 46 + 24, 5, 0, Math.PI * 2)
        ctx.stroke()
        ctx.beginPath()
        ctx.arc(290, 59 + 24, 9, Math.PI, 0)
        ctx.stroke()

        // Right person
        ctx.beginPath()
        ctx.arc(310, 46 + 24, 5, 0, Math.PI * 2)
        ctx.stroke()
        ctx.beginPath()
        ctx.arc(310, 59 + 24, 9, Math.PI, 0)
        ctx.stroke()

        // Center main person (foreground/slightly larger)
        ctx.fillStyle = '#ff5f00'
        ctx.beginPath()
        ctx.arc(300, 43 + 24, 6, 0, Math.PI * 2)
        ctx.fill()
        ctx.stroke()

        ctx.beginPath()
        ctx.arc(300, 58 + 24, 11, Math.PI, 0)
        ctx.fill()
        ctx.stroke()
      }

      // Title
      ctx.font = '700 24px "Manrope", "Inter", "Segoe UI", sans-serif'
      ctx.fillStyle = '#1b1c1c'
      ctx.textAlign = 'center'
      ctx.fillText(group.name, 300, y + 115)

      // Subtitle
      ctx.font = '500 13px "Inter", "Segoe UI", sans-serif'
      ctx.fillStyle = '#5f5e5f'
      ctx.fillText('Group Balances & Settlements Ledger', 300, y + 138)

      // 4. Perforated line at notches
      ctx.beginPath()
      ctx.setLineDash([4, 6])
      ctx.strokeStyle = '#e4dfe0'
      ctx.lineWidth = 2
      ctx.moveTo(x + notchRadius + 6, yNotch)
      ctx.lineTo(x + w - notchRadius - 6, yNotch)
      ctx.stroke()
      ctx.setLineDash([])

      // 5. Meta section
      let currentY = yNotch + 36

      // Group Code
      ctx.font = '700 10px "Inter", "Segoe UI", sans-serif'
      ctx.fillStyle = '#939495'
      ctx.textAlign = 'left'
      ctx.fillText('GROUP CODE', x + 36, currentY)

      ctx.font = '700 14px "Inter", "Segoe UI", sans-serif'
      ctx.fillStyle = '#ff5f00'
      ctx.fillText(group.code || '000000', x + 36, currentY + 20)

      // Total Debt
      const totalOwed = activeDebts.reduce((sum, d) => sum + d.amount, 0)
      ctx.font = '700 10px "Inter", "Segoe UI", sans-serif'
      ctx.fillStyle = '#939495'
      ctx.textAlign = 'right'
      ctx.fillText('TOTAL PENDING SETTLEMENTS', x + w - 36, currentY)

      ctx.font = '700 16px "Inter", "Segoe UI", sans-serif'
      ctx.fillStyle = '#ff5f00'
      ctx.fillText(formatPHP(totalOwed), x + w - 36, currentY + 20)

      currentY += 45

      // Perforated line before ledger
      ctx.beginPath()
      ctx.setLineDash([4, 6])
      ctx.strokeStyle = '#e4dfe0'
      ctx.lineWidth = 2
      ctx.moveTo(x + 36, currentY)
      ctx.lineTo(x + w - 36, currentY)
      ctx.stroke()
      ctx.setLineDash([])

      currentY += 24

      // 6. Ledger box container
      const boxX = x + 20
      const boxW = w - 40
      const boxH = settlementBoxHeight
      const boxY = currentY

      ctx.fillStyle = '#faf8f7'
      drawRoundedRect(ctx, boxX, boxY, boxW, boxH, 16)
      ctx.fill()

      ctx.strokeStyle = '#eae6e5'
      ctx.lineWidth = 1
      ctx.stroke()

      // Header labels inside box
      ctx.font = '700 8px "Inter", "Segoe UI", sans-serif'
      ctx.fillStyle = '#939495'

      // Column 1
      ctx.textAlign = 'left'
      ctx.fillText('WHO OWES', boxX + 16, boxY + 30)

      // Column 2
      ctx.fillText('WHO IS OWED', boxX + 190, boxY + 30)

      // Column 3
      ctx.textAlign = 'right'
      ctx.fillText('AMOUNT', boxX + boxW - 16, boxY + 30)

      ctx.beginPath()
      ctx.strokeStyle = '#eae6e5'
      ctx.lineWidth = 1
      ctx.moveTo(boxX + 16, boxY + 44)
      ctx.lineTo(boxX + boxW - 16, boxY + 44)
      ctx.stroke()

      ctx.font = '600 12px "Inter", "Segoe UI", sans-serif'
      if (activeDebts.length === 0) {
        ctx.textAlign = 'center'
        ctx.fillStyle = '#16a34a'
        ctx.fillText('🎉 Everyone is fully settled!', 300, boxY + 68)
      } else {
        activeDebts.forEach((debt, idx) => {
          const rowY = boxY + 68 + (idx * rowHeight)
          const debtor = members.find(m => m.user_id === debt.from)?.username || 'Unknown'
          const creditor = members.find(m => m.user_id === debt.to)?.username || 'Unknown'

          // Column 1: Who owes
          ctx.textAlign = 'left'
          ctx.fillStyle = '#1b1c1c'
          ctx.fillText(debtor, boxX + 16, rowY)

          // Column 2: Who is owed
          ctx.fillStyle = '#5f5e5f'
          ctx.fillText(creditor, boxX + 190, rowY)

          // Column 3: Amount
          ctx.textAlign = 'right'
          ctx.fillStyle = '#ba1a1a'
          ctx.fillText(formatPHP(debt.amount), boxX + boxW - 16, rowY)
        })
      }
      ctx.textAlign = 'left'

      // 7. Bottom perforated line
      currentY += boxH + 16
      ctx.beginPath()
      ctx.setLineDash([4, 6])
      ctx.strokeStyle = '#e4dfe0'
      ctx.lineWidth = 2
      ctx.moveTo(x + 12, currentY)
      ctx.lineTo(x + w - 12, currentY)
      ctx.stroke()
      ctx.setLineDash([])

      setReceiptProgress(80)
      setReceiptProgressText('Generating secure join QR code...')
      await sleep(250)

      // 8. Generate and Draw QR Code
      currentY += 24
      const qrDataUrl = await QRCode.toDataURL(inviteUrl, {
        margin: 1,
        color: { dark: '#1c1b1c', light: '#ffffff' }
      })
      const qrImg = new Image()
      qrImg.src = qrDataUrl
      await new Promise((resolve) => {
        qrImg.onload = resolve
      })
      ctx.drawImage(qrImg, 300 - 65, currentY, 130, 130)

      // QR Instructions
      currentY += 145
      ctx.font = '700 10px "Inter", "Segoe UI", sans-serif'
      ctx.fillStyle = '#939495'
      ctx.textAlign = 'center'
      ctx.fillText('SCAN TO JOIN THE GROUP', 300, currentY)

      ctx.font = '600 11px "Inter", "Segoe UI", sans-serif'
      ctx.fillStyle = '#ff5f00'
      ctx.fillText('kalaphati.vercel.app', 300, currentY + 18)

      // 9. Bottom wavy scallops visual cutout
      ctx.fillStyle = '#fff1eb'
      const scallopRadius = 14
      const numScallops = 19
      const scallopSpacing = w / numScallops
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

      // Download trigger
      const imgUrl = canvas.toDataURL('image/png')
      const link = document.createElement('a')
      link.download = `${group.name.replace(/\s+/g, '_')}_Balances.png`
      link.href = imgUrl
      link.click()

      setReceiptProgress(100)
      setReceiptProgressText('Balances receipt downloaded successfully!')
      await sleep(1000)
    } catch (err) {
      console.error('Failed to generate balances receipt:', err)
    } finally {
      setIsGeneratingReceipt(false)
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

      await db.logActivity({
        group_id: groupId,
        user_id: user?.id,
        action_type: 'GROUP_UPDATE',
        description: `${user?.username || 'Someone'} updated group settings`
      })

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

  const groupBills = (bills || []).filter((b) => b.group_id === groupId)
  const totalSpending = groupBills.reduce((sum, bill) => sum + bill.total_amount, 0)
  const sortedBills = [...groupBills].sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())

  const itemsPerPage = 7
  const totalPages = Math.ceil(sortedBills.length / itemsPerPage)
  const safeActivityPage = Math.max(1, Math.min(activityPage, totalPages || 1))
  const paginatedBills = sortedBills.slice((safeActivityPage - 1) * itemsPerPage, safeActivityPage * itemsPerPage)

  // Balance calculations for current user
  let youAreOwed = 0
  let youOwe = 0

  localGroupBalances.forEach(bal => {
    if (bal.to === user?.id) youAreOwed += bal.amount
    if (bal.from === user?.id) youOwe += bal.amount
  })

  const debtors = new Set()
  const creditors = new Set()
  localGroupBalances.forEach(bal => {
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
      value: groupBills.length.toString(),
      sub: '',
      icon: 'pending_actions',
      iconColor: 'text-secondary',
    },
  ]

  const isAnyModalOpen = showLogExpense || !!billToEdit || !!selectedBill || showAddPerson || showShare || showEditGroup || showPin || showLeaveConfirm || showDeleteConfirm || showRemovedModal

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
                <button
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(group.pin)
                      setToast({ show: true, message: 'PIN copied to clipboard!', type: 'success' })
                    } catch (err) {
                      setToast({ show: true, message: 'Failed to copy PIN.', type: 'error' })
                    }
                  }}
                  style={{ background: 'transparent', border: 'none', padding: 0, display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}
                  title="Click to copy PIN"
                >
                  <span style={{ fontSize: '14px', fontWeight: 600, color: 'var(--color-secondary)', letterSpacing: '0.1em', fontFamily: 'monospace' }}>
                    PIN: {showPin ? group.pin : '*'.repeat(group.pin.length)}
                  </span>
                  <span className="material-symbols-outlined" style={{ fontSize: '16px', color: 'var(--color-secondary)', opacity: 0.7 }}>
                    content_copy
                  </span>
                </button>
                <div style={{ width: '1px', height: '14px', background: 'var(--color-outline-variant)', opacity: 0.5 }} />
                <button
                  onClick={() => setShowPin(!showPin)}
                  style={{ background: 'transparent', border: 'none', color: 'var(--color-secondary)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                  title={showPin ? 'Hide PIN' : 'Show PIN'}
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
                    width: '32px', height: '32px', borderRadius: '50%',
                    backgroundColor: m.is_offline ? 'var(--color-surface-container-high)' : 'var(--color-primary-container)',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    border: m.is_offline ? '2px dashed var(--color-outline-variant)' : '2px solid var(--color-background)',
                    marginLeft: i === 0 ? '0' : '-8px', position: 'relative', zIndex: 10 - i
                  }}
                  title={`${cleanUsername(m.username)}${m.is_offline ? ' (Dummy)' : ''}`}
                >
                  <span style={{ color: m.is_offline ? 'var(--color-secondary)' : 'var(--color-on-primary)', fontSize: '11px', fontWeight: 600 }}>
                    {getInitials(cleanUsername(m.username))}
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
            className="db-btn-outline w-full sm:flex-1 lg:flex-initial lg:w-auto justify-center"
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
            id="tour-gdp-invite-btn"
            className="db-btn-outline w-full sm:flex-1 lg:flex-initial lg:w-auto justify-center"
            style={{ padding: '10px 16px', display: 'flex', alignItems: 'center', gap: '8px' }}
          >
            <span className="material-symbols-outlined" style={{ fontSize: '18px' }}>person_add</span>
            Invite
          </button>

          <button
            onClick={() => setShowLogs(true)}
            className="db-btn-outline w-full sm:flex-1 lg:flex-initial lg:w-auto justify-center"
            style={{ padding: '10px 16px', display: 'flex', alignItems: 'center', gap: '8px' }}
          >
            <span className="material-symbols-outlined" style={{ fontSize: '18px' }}>history</span>
            History
          </button>

          {isOwner ? (
            <button
              onClick={() => setShowDeleteConfirm(true)}
              className="db-btn-outline w-full sm:flex-1 lg:flex-initial lg:w-auto justify-center"
              style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--color-error)', borderColor: 'rgba(186,26,26,0.3)', background: 'transparent' }}
            >
              <span className="material-symbols-outlined" style={{ fontSize: '18px' }}>delete</span>
              Delete Group
            </button>
          ) : (
            <button
              onClick={() => setShowLeaveConfirm(true)}
              className="db-btn-outline w-full sm:flex-1 lg:flex-initial lg:w-auto justify-center"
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
              {dataLoading ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '6px' }}>
                  <div className="skeleton-box" style={{ height: '28px', width: '75%', borderRadius: '8px' }} />
                  <div className="skeleton-box" style={{ height: '14px', width: '50%', borderRadius: '4px' }} />
                </div>
              ) : (
                <>
                  <h3 className={`db-stat-value ${card.valueColor === 'text-primary-container' ? 'db-stat-value--accent' : ''}`} style={card.valueColor === 'text-error' ? { color: 'var(--color-error)' } : card.valueColor === 'text-success' ? { color: 'var(--color-success)' } : {}}>
                    {card.value}
                  </h3>
                  {card.sub && <p className="db-stat-sub">{card.sub}</p>}
                </>
              )}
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
                onClick={() => {
                  if (!selectedMemberId) {
                    setToast({ show: true, message: 'Please select a member to delete first.', type: 'error' })
                    return
                  }
                  if (selectedMemberId === user?.id) {
                    setToast({ show: true, message: 'You cannot remove yourself. Use the "Leave Group" button instead.', type: 'error' })
                    return
                  }
                  setShowRemoveConfirm(true)
                }}
                className="db-btn-outline flex items-center justify-center p-2 sm:px-4"
                style={{
                  color: (!selectedMemberId || selectedMemberId === user?.id) ? 'var(--color-secondary)' : 'var(--color-error)',
                  borderColor: (!selectedMemberId || selectedMemberId === user?.id) ? 'var(--color-outline-variant)' : 'rgba(186,26,26,0.3)',
                  opacity: (!selectedMemberId || selectedMemberId === user?.id) ? 0.5 : 1,
                  cursor: 'pointer'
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
              id="tour-gdp-add-person-btn"
            >
              <span className="hidden sm:inline">Add Person</span>
              <span className="inline sm:hidden material-symbols-outlined" style={{ fontSize: '20px' }}>person_add</span>
            </button>
            <button
              onClick={handleDownloadBalancesReceipt}
              className="db-btn-outline flex items-center justify-center p-2 sm:px-4 gap-2"
              title="Receipt"
              id="tour-gdp-receipt-btn"
              style={{
                background: 'rgba(255, 95, 0, 0.08)',
                color: 'var(--color-primary)',
                border: '1px solid rgba(255, 95, 0, 0.2)',
                boxShadow: 'none',
              }}
            >
              <span className="material-symbols-outlined" style={{ fontSize: '20px' }}>receipt_long</span>
              <span className="hidden sm:inline">Receipt</span>
            </button>
          </div>
        </div>

        <div className="db-card" style={{ padding: '20px', overflow: 'hidden' }}>
          {dataLoading ? (
            <div style={{ display: 'flex', gap: '16px', overflowX: 'auto', paddingBottom: '8px' }}>
              {[1, 2, 3, 4].map((n) => (
                <div
                  key={n}
                  style={{
                    display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px',
                    padding: '12px 16px', minWidth: '100px', borderRadius: '12px',
                    border: '1px solid var(--color-surface-container)',
                    background: 'var(--color-surface-container-lowest)', flexShrink: 0
                  }}
                >
                  <div className="skeleton-box" style={{ width: '40px', height: '40px', borderRadius: '50%' }} />
                  <div className="skeleton-box" style={{ width: '60px', height: '12px', borderRadius: '4px' }} />
                </div>
              ))}
            </div>
          ) : members.length === 0 ? (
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
                      <div style={{
                        width: '48px',
                        height: '48px',
                        borderRadius: '50%',
                        backgroundColor: member.is_offline ? 'var(--color-surface-container-high)' : 'var(--color-primary-container)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        border: member.is_offline ? '1px dashed var(--color-outline-variant)' : 'none'
                      }}>
                        <span style={{
                          color: member.is_offline ? 'var(--color-secondary)' : 'var(--color-on-primary)',
                          fontWeight: 600,
                          fontSize: '16px'
                        }}>
                          {getInitials(cleanUsername(member.username))}
                        </span>
                      </div>
                      <div style={{ textAlign: 'center' }}>
                        <span style={{ fontSize: '13px', fontWeight: 600, color: 'var(--color-on-surface)', display: 'block' }}>
                          {cleanUsername(member.username)}
                        </span>
                        {isCurrentUser ? (
                          <span style={{ fontSize: '11px', color: 'var(--color-secondary)' }}>(You)</span>
                        ) : member.is_offline ? (
                          <span style={{ fontSize: '11px', color: 'var(--color-secondary)', display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                            <span className="material-symbols-outlined" style={{ fontSize: '11px' }}>person_off</span>
                            Dummy
                          </span>
                        ) : null}
                      </div>
                    </button>
                  )
                })}
              </div>

              {/* Debt Details for Selected Member */}
              {selectedMemberId && (
                <div style={{ borderTop: '1px solid var(--color-surface-container)', paddingTop: '20px' }}>
                  <h4 style={{ fontSize: '14px', fontWeight: 600, color: 'var(--color-on-background)', marginBottom: '16px' }}>
                    Owed to {cleanUsername(members.find(m => m.user_id === selectedMemberId)?.username)}
                  </h4>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', maxHeight: '300px', overflowY: 'auto', paddingRight: '8px' }}>
                    {(() => {
                      const owingDetails = (localGroupBalances || []).filter(b => b.to === selectedMemberId && b.amount > 0);
                      if (owingDetails.length === 0) {
                        return <p style={{ fontSize: '13px', color: 'var(--color-secondary)' }}>No outstanding balances owed to this person.</p>
                      }
                      return owingDetails.map(debt => {
                        const debtor = members.find(m => m.user_id === debt.from)
                        return (
                          <div key={debt.from} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px', background: 'var(--color-surface-container-lowest)', border: '1px solid var(--color-surface-container)', borderRadius: '8px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                              <div style={{
                                width: '32px',
                                height: '32px',
                                borderRadius: '50%',
                                backgroundColor: 'var(--color-surface-container-high)',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                border: debtor?.is_offline ? '1px dashed var(--color-outline-variant)' : 'none'
                              }}>
                                <span style={{ color: 'var(--color-on-surface)', fontWeight: 600, fontSize: '12px' }}>
                                  {getInitials(cleanUsername(debtor?.username) || '?')}
                                </span>
                              </div>
                              <span style={{ fontSize: '14px', fontWeight: 500, color: 'var(--color-on-surface)', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                                <span>{cleanUsername(debtor?.username) || 'Unknown'}</span>
                                {debtor?.is_offline && (
                                  <span style={{ fontSize: '10px', color: 'var(--color-secondary)', display: 'inline-flex', alignItems: 'center', gap: '2px', background: 'var(--color-surface-container)', padding: '1px 4px', borderRadius: '3px' }}>Dummy</span>
                                )}
                                <span style={{ color: 'var(--color-secondary)', fontWeight: 400 }}>owes</span>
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
            <h3 className="db-section-title" style={{ margin: 0 }}>Recent Expenses</h3>
            <div style={{ display: 'flex', gap: '8px' }}>
              <button
                onClick={() => setShowGroupScanner(true)}
                className="db-btn-outline flex items-center justify-center p-2 sm:px-3 gap-2"
                style={{ borderColor: 'var(--color-primary-container)', color: 'var(--color-primary-container)', background: 'rgba(255, 95, 0, 0.05)' }}
                title="Scan Receipt with AI"
              >
                <span className="material-symbols-outlined" style={{ fontSize: '18px' }}>auto_awesome</span>
                <span className="hidden sm:inline">Scan Receipt</span>
              </button>
              <button
                onClick={() => {
                  setBillToEdit(null)
                  setPrefilledReceiptData(null)
                  setShowLogExpense(true)
                }}
                className="db-btn-primary flex items-center justify-center p-2 sm:px-4 gap-2"
                title="Log Expense"
                id="tour-gdp-log-expense-btn"
              >
                <span className="material-symbols-outlined" style={{ fontSize: '20px' }}>add</span>
                <span className="hidden sm:inline">Log Expense</span>
              </button>
            </div>
          </div>

          {!sortedBills || sortedBills.length === 0 ? (
            <div className="db-empty-state" style={{ borderTop: '1px solid var(--color-surface-container)' }}>
              <div className="db-empty-icon-wrap">
                <span className="material-symbols-outlined db-empty-icon">receipt_long</span>
              </div>
              <h5 className="db-empty-heading">No expenses yet</h5>
              <p className="db-empty-sub" style={{ marginBottom: 0 }}>
                Log an expense to start splitting bills with the group.
              </p>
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
                      id={idx === 0 ? "tour-gdp-first-expense" : undefined}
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
          setIsSwitchingModal(false)
        }}
        onCancel={() => {
          if (billToEdit) {
            setIsSwitchingModal(true)
            setTransitionDirection('backward')
            setSelectedBill(billToEdit)
            setBillToEdit(null)
          } else {
            setShowLogExpense(false)
            setIsSwitchingModal(false)
          }
        }}
        group={group}
        members={members}
        billToEdit={billToEdit}
        prefilledReceipt={prefilledReceiptData}
        skipBackdrop={isSwitchingModal}
        animationType={isSwitchingModal ? transitionDirection : 'default'}
      />
      <ReceiptScannerModal
        isOpen={showGroupScanner}
        onClose={() => setShowGroupScanner(false)}
        onApplyReceipt={(data) => {
          setPrefilledReceiptData(data)
          setBillToEdit(null)
          setShowLogExpense(true)
        }}
      />
      <TransactionDetailModal
        isOpen={!!selectedBill}
        onClose={() => {
          setSelectedBill(null)
          setIsSwitchingModal(false)
        }}
        onEdit={(bill) => {
          setIsSwitchingModal(true)
          setTransitionDirection('forward')
          setBillToEdit(bill)
          setSelectedBill(null)
        }}
        bill={selectedBill}
        members={members}
        group={group}
        skipBackdrop={isSwitchingModal}
        animationType={isSwitchingModal ? transitionDirection : 'default'}
      />

      {/* Add Person Modal */}
      <Modal isOpen={showAddPerson} onClose={() => setShowAddPerson(false)} title="Add Dummy Person" size="sm">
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
            Are you sure you want to remove <strong>{cleanUsername(members.find(m => m.user_id === selectedMemberId)?.username)}</strong> from this group? This action cannot be undone.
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

      {/* Activity Log Modal */}
      <ActivityLogModal
        isOpen={showLogs}
        onClose={() => setShowLogs(false)}
        groupId={groupId}
      />

      {/* Receipt Generation Progress HUD */}
      <ReceiptProgressModal
        isOpen={isGeneratingReceipt}
        progress={receiptProgress}
        statusText={receiptProgressText}
      />

      {/* Toast Notification */}
      {toast.show && createPortal(
        <div className={`kh-toast ${toast.type === 'error' ? 'kh-toast--error' : ''}`}>
          <span className="material-symbols-outlined" style={{ fontSize: '20px' }}>
            {toast.type === 'error' ? 'error' : 'info'}
          </span>
          <span>{toast.message}</span>
        </div>,
        document.body
      )}

      {showMembersTour && !isAnyModalOpen && (
        <OnboardingTour
          steps={membersTourSteps}
          onComplete={() => {
            if (user?.id) {
              updateOnboardingStatus('gdp_members_tour_completed', true)
            }
            setShowMembersTour(false)
          }}
          onSkip={() => {
            if (user?.id) {
              updateOnboardingStatus('gdp_members_tour_completed', true)
            }
            setShowMembersTour(false)
          }}
        />
      )}

      {showReceiptTour && !isAnyModalOpen && (
        <OnboardingTour
          steps={receiptTourSteps}
          onComplete={() => {
            if (user?.id) {
              updateOnboardingStatus('gdp_receipt_tour_completed', true)
            }
            setShowReceiptTour(false)
          }}
          onSkip={() => {
            if (user?.id) {
              updateOnboardingStatus('gdp_receipt_tour_completed', true)
            }
            setShowReceiptTour(false)
          }}
        />
      )}
    </div>
  )
}
