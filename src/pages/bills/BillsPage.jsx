import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import { useBills } from '../../context/BillsContext'
import { formatPHP, truncate } from '../../lib/constants'
import { supabase } from '../../lib/supabase'
import ReceiptProgressModal from '../../components/ui/ReceiptProgressModal'
import Modal from '../../components/ui/Modal'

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

export default function BillsPage() {
  const { user } = useAuth()
  const { bills, userBalances, loading, fetchUserBills, fetchUserBalances } = useBills()
  const navigate = useNavigate()

  const [currentPage, setCurrentPage] = useState(1)
  const itemsPerPage = 10
  const totalPages = Math.max(1, Math.ceil(bills.length / itemsPerPage))
  const safeCurrentPage = Math.min(currentPage, totalPages)

  const indexOfLastItem = safeCurrentPage * itemsPerPage
  const indexOfFirstItem = indexOfLastItem - itemsPerPage
  const currentBills = bills.slice(indexOfFirstItem, indexOfLastItem)

  // CSV Export states
  const [isExporting, setIsExporting] = useState(false)
  const [exportProgress, setExportProgress] = useState(0)
  const [exportProgressText, setExportProgressText] = useState('')
  const [showNoExportModal, setShowNoExportModal] = useState(false)

  function escapeCSV(val) {
    if (val === null || val === undefined) return ''
    let str = String(val)
    str = str.replace(/"/g, '""')
    if (str.includes(',') || str.includes('"') || str.includes('\n') || str.includes('\r')) {
      return `"${str}"`
    }
    return str
  }

  async function handleExportCSV() {
    if (!bills || bills.length === 0) {
      setShowNoExportModal(true)
      return
    }

    setIsExporting(true)
    setExportProgress(10)
    setExportProgressText('Analyzing transaction history...')
    
    const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

    try {
      await sleep(400)
      setExportProgress(25)
      setExportProgressText('Resolving member profiles...')

      // Collect unique user IDs
      const userIds = new Set()
      bills.forEach(bill => {
        if (bill.paid_by) userIds.add(bill.paid_by)
        bill.items?.forEach(item => {
          item.assigned_to?.forEach(uid => {
            if (uid) userIds.add(uid)
          })
        })
      })

      // Fetch user profiles from database
      const userMap = {}
      if (userIds.size > 0) {
        const { data: userData } = await supabase
          .from('be_users')
          .select('id, username')
          .in('id', Array.from(userIds))
        userData?.forEach(u => {
          userMap[u.id] = u.username
        })
      }

      await sleep(300)
      setExportProgress(50)
      setExportProgressText('Formatting transaction data...')
      await sleep(350)

      setExportProgress(75)
      setExportProgressText('Compiling CSV rows and shares...')
      await sleep(300)

      // 1. Export Overview Summary Table
      const summaryHeaders = ['Export Date', 'Total Transactions', 'Total Expenses (PHP)']
      const summaryRow = [
        new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'numeric', day: 'numeric' }),
        bills.length,
        `Php ${totalExpenses.toFixed(2)}`
      ]

      // 2. Detailed Transactions Table
      const headers = [
        'Date', 
        'Description', 
        'Group', 
        'Paid By', 
        'Total Amount (PHP)', 
        'Notes', 
        'Items Summary',
        'Individual Shares',
        'Outstanding Debts'
      ]
      const rows = bills.map(bill => {
        const dateStr = new Date(bill.created_at).toLocaleDateString('en-US', {
          year: 'numeric',
          month: 'numeric',
          day: 'numeric'
        })
        const payer = bill.payer_name || userMap[bill.paid_by] || 'Unknown'
        const total = bill.total_amount || 0
        const notes = bill.notes || ''
        
        // Compile items summary
        const itemsSummary = (bill.items || [])
          .map(item => `${item.name} (Php ${item.price.toFixed(2)})`)
          .join(', ')

        // Compute individual shares
        const shares = {}
        bill.items?.forEach(item => {
          const splitCount = item.assigned_to?.length || 0
          if (splitCount > 0) {
            const splitAmount = item.price / splitCount
            item.assigned_to.forEach(uid => {
              shares[uid] = (shares[uid] || 0) + splitAmount
            })
          }
        })

        const individualSharesList = Object.entries(shares).map(([uid, amount]) => {
          const name = userMap[uid] || (uid === bill.paid_by ? bill.payer_name : 'Unknown')
          return `${name}: Php ${amount.toFixed(2)}`
        })
        const individualSharesStr = individualSharesList.join(', ') || 'None'

        // Compute debts
        const debtsList = []
        Object.entries(shares).forEach(([uid, amount]) => {
          if (uid === bill.paid_by) return // Payer does not owe themselves
          const isSettled = bill.settlements?.some(s => s.user_id === uid && s.is_settled)
          const name = userMap[uid] || 'Unknown'
          const status = isSettled ? 'Settled' : 'Pending'
          const owedAmount = isSettled ? 0 : amount
          debtsList.push(`${name} owes ${payer} Php ${owedAmount.toFixed(2)} (${status})`)
        })
        const debtsStr = debtsList.join(', ') || 'None'

        return [
          dateStr,
          bill.title,
          bill.group_name,
          payer,
          total.toFixed(2),
          notes,
          itemsSummary,
          individualSharesStr,
          debtsStr
        ]
      })

      const csvContent = [
        ['FINANCIAL OVERVIEW SUMMARY'].map(escapeCSV).join(','),
        summaryHeaders.map(escapeCSV).join(','),
        summaryRow.map(escapeCSV).join(','),
        '', // spacer row
        '', // spacer row
        ['DETAILED TRANSACTION LOG'].map(escapeCSV).join(','),
        headers.map(escapeCSV).join(','),
        ...rows.map(row => row.map(escapeCSV).join(','))
      ].join('\r\n')

      setExportProgress(90)
      setExportProgressText('Generating download package...')
      await sleep(350)

      // Create download link and trigger click
      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.setAttribute('href', url)
      link.setAttribute('download', `KalapHati_Transactions_${new Date().toISOString().slice(0,10)}.csv`)
      link.style.visibility = 'hidden'
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)

      setExportProgress(100)
      setExportProgressText('CSV file downloaded successfully!')
      await sleep(1200)
      
      setIsExporting(false)
    } catch (err) {
      alert('Failed to export transactions: ' + err.message)
      setIsExporting(false)
    }
  }

  useEffect(() => {
    if (user?.id) {
      fetchUserBills(user.id)
      fetchUserBalances(user.id)
    }
  }, [user, fetchUserBills, fetchUserBalances])

  // Listen to Supabase Realtime events to sync database in real-time
  useEffect(() => {
    if (!user?.id) return

    const channel = supabase
      .channel(`bills-realtime-${user.id}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public' },
        () => {
          fetchUserBills(user.id)
          fetchUserBalances(user.id)
        }
      )
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  }, [fetchUserBills, fetchUserBalances, user])

  const totalExpenses = bills.reduce((sum, bill) => sum + bill.total_amount, 0)

  return (
    <div className="bll-page animate-fade-in">
      <div className="db-card bll-header-card">
        <div className="bll-header-inner">
          <div>
            <p className="db-eyebrow">Financial Overview</p>
            <h2 className="bll-title">Transactions</h2>
            <p className="bll-subtitle">
              Manage and track shared expenses across all your groups.
            </p>
          </div>
        </div>
      </div>

      <div className="bll-stats-grid">
        <div className="db-card db-snapshot-card animate-slide-up" style={{ animationDelay: '0ms' }}>
          <div className="db-snapshot-header">
            <h3 className="db-section-title">Overview</h3>
            <span className="material-symbols-outlined db-snapshot-icon">insights</span>
          </div>
          <div className="bll-snapshot-rows">
            <div className="db-snapshot-row db-snapshot-row--owe">
              <p className="db-snapshot-label">Total Expenses</p>
              <p className="db-snapshot-value">{formatPHP(totalExpenses)}</p>
            </div>
            <div className="db-snapshot-row db-snapshot-row--owed">
              <p className="db-snapshot-label">Total Transactions</p>
              <p className="db-snapshot-value">{bills.length}</p>
            </div>
          </div>
        </div>
      </div>

      <div className="db-card bll-list-card">
        <div className="bll-list-header">
          <h3 className="db-section-title">Recent History</h3>
          <button 
            className="bll-export-btn" 
            onClick={handleExportCSV}
            disabled={isExporting}
          >
            Export CSV <span className="material-symbols-outlined text-sm align-middle">download</span>
          </button>
        </div>

        {loading ? (
          <div className="db-loading"><div className="db-spinner" /></div>
        ) : bills.length === 0 ? (
          <div className="db-empty-state">
            <div className="db-empty-icon-wrap">
              <span className="material-symbols-outlined db-empty-icon">receipt_long</span>
            </div>
            <h5 className="db-empty-heading">No transactions yet</h5>
            <p className="db-empty-sub">
              Create a group and log a new expense to see your transaction history here.
            </p>
          </div>
        ) : (
          <>
            {/* Desktop Table view */}
            <div className="bll-table-wrap">
              <table className="bll-table">
                <thead>
                  <tr>
                    <th className="w-date">Date</th>
                    <th>Description</th>
                    <th>Group</th>
                    <th>Payer</th>
                    <th className="text-right w-amount">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {currentBills.map((bill, index) => {
                    const dateStr = new Date(bill.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
                    const isYou = bill.paid_by === user?.id
                    return (
                      <tr key={bill.id} onClick={() => navigate(`/groups/${bill.group_id}`)} className="animate-slide-up cursor-pointer" style={{ animationDelay: `${index * 30}ms` }}>
                        <td className="bll-td-secondary">{dateStr}</td>
                        <td>
                          <div className="bll-desc-col">
                            <div className="bll-desc-icon">
                              <span className="material-symbols-outlined text-sm">receipt_long</span>
                            </div>
                            <span className="bll-desc-text">{truncate(bill.title, 30)}</span>
                          </div>
                        </td>
                        <td>
                          <span className="bll-badge">{bill.group_name}</span>
                        </td>
                        <td>
                          <div className="bll-payer-col">
                            <div className={`bll-payer-avatar ${isYou ? 'you' : ''}`}>
                              {isYou ? 'Y' : bill.payer_name?.charAt(0).toUpperCase()}
                            </div>
                            <span className="bll-payer-name">{isYou ? 'You' : bill.payer_name}</span>
                          </div>
                        </td>
                        <td className="text-right bll-amount-text">
                          {formatPHP(bill.total_amount)}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Card list view */}
            <div className="bll-mobile-list">
              {currentBills.map((bill, index) => {
                const dateStr = new Date(bill.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
                const isYou = bill.paid_by === user?.id
                return (
                  <div
                    key={bill.id}
                    onClick={() => navigate(`/groups/${bill.group_id}`)}
                    className="db-activity-item animate-slide-up"
                    style={{ animationDelay: `${index * 30}ms` }}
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
                          Paid by {isYou ? 'You' : bill.payer_name}
                        </span>
                      </div>
                      <span className="material-symbols-outlined db-activity-chevron">chevron_right</span>
                    </div>
                  </div>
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
                {getPaginationRange(safeCurrentPage, totalPages).map((pageNum, idx) => {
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

                  const isActive = pageNum === safeCurrentPage
                  return (
                    <button
                      key={pageNum}
                      onClick={() => setCurrentPage(pageNum)}
                      className={`bll-page-btn ${isActive ? 'active' : ''}`}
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

      {/* CSV Export Progress HUD */}
      <ReceiptProgressModal
        isOpen={isExporting}
        progress={exportProgress}
        statusText={exportProgressText}
        title="Exporting CSV"
        successTitle="Export Complete!"
        icon="download"
        successIcon="task_alt"
      />

      {/* No Transactions Modal */}
      <Modal 
        isOpen={showNoExportModal} 
        onClose={() => setShowNoExportModal(false)} 
        title="No Transactions" 
        size="sm"
      >
        <div className="modal-content" style={{ display: 'flex', flexDirection: 'column', gap: '20px', alignItems: 'center', textAlign: 'center', padding: '10px 0' }}>
          <div style={{
            width: '64px',
            height: '64px',
            borderRadius: '50%',
            background: 'rgba(239, 68, 68, 0.1)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: 'var(--color-error)'
          }}>
            <span className="material-symbols-outlined" style={{ fontSize: '32px' }}>warning</span>
          </div>
          <div>
            <h4 style={{ fontSize: '16px', fontWeight: 600, color: 'var(--color-on-surface)', marginBottom: '8px' }}>
              No Data to Export
            </h4>
            <p style={{ fontSize: '14px', color: 'var(--color-secondary)', lineHeight: '1.5', margin: 0 }}>
              You don't have any logged transactions or shared bills yet. Create or join a group and log a new expense to get started!
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowNoExportModal(false)}
            className="modal-btn-primary"
            style={{ width: '100%', marginTop: '8px' }}
          >
            Got it
          </button>
        </div>
      </Modal>
    </div>
  )
}

