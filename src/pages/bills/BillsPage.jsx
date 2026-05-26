import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import { useBills } from '../../context/BillsContext'
import { formatPHP, truncate } from '../../lib/constants'
import { supabase } from '../../lib/supabase'

export default function BillsPage() {
  const { user } = useAuth()
  const { bills, userBalances, loading, fetchUserBills, fetchUserBalances } = useBills()
  const navigate = useNavigate()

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
        <div className="db-card bll-stat-card animate-slide-up" style={{ animationDelay: '0ms' }}>
          <div className="db-stat-top">
            <span className="db-stat-label">Total Expenses</span>
            <span className="material-symbols-outlined db-stat-icon">payments</span>
          </div>
          <div className="db-stat-bottom">
            <h3 className="db-stat-value">{formatPHP(totalExpenses)}</h3>
            <p className="db-stat-sub">Across all logged bills</p>
          </div>
        </div>
      </div>

      <div className="db-card bll-list-card">
        <div className="bll-list-header">
          <h3 className="db-section-title">Recent History</h3>
          <button className="bll-export-btn">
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
                  {bills.map((bill, index) => {
                    const dateStr = new Date(bill.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
                    const isYou = bill.paid_by === user?.id
                    return (
                      <tr key={bill.id} onClick={() => navigate(`/groups/${bill.group_id}`)} className="animate-slide-up cursor-pointer" style={{ animationDelay: `${index * 30}ms` }}>
                        <td className="bll-td-secondary">{dateStr}</td>
                        <td>
                          <div className="bll-desc-col">
                            <div className="bll-desc-icon">
                              <span className="material-symbols-outlined text-sm">restaurant</span>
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
              {bills.map((bill, index) => {
                const dateStr = new Date(bill.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
                const isYou = bill.paid_by === user?.id
                return (
                  <div
                    key={bill.id}
                    onClick={() => navigate(`/groups/${bill.group_id}`)}
                    className="bll-mobile-card animate-slide-up"
                    style={{ animationDelay: `${index * 30}ms` }}
                  >
                    <div className="bll-mobile-card__top">
                      <span className="bll-mobile-card__date">{dateStr}</span>
                      <span className="bll-mobile-card__amount">{formatPHP(bill.total_amount)}</span>
                    </div>

                    <div className="bll-mobile-card__middle">
                      <div className="bll-desc-icon">
                        <span className="material-symbols-outlined text-sm">restaurant</span>
                      </div>
                      <span className="bll-desc-text">{truncate(bill.title, 30)}</span>
                    </div>

                    <div className="bll-mobile-card__bottom">
                      <div className="bll-payer-col">
                        <div className={`bll-payer-avatar ${isYou ? 'you' : ''}`}>
                          {isYou ? 'Y' : bill.payer_name?.charAt(0).toUpperCase()}
                        </div>
                        <span className="bll-payer-name">{isYou ? 'You' : bill.payer_name}</span>
                      </div>
                      <span className="bll-badge">{bill.group_name}</span>
                    </div>
                  </div>
                )
              })}
            </div>
          </>
        )}
      </div>
    </div>
  )
}

