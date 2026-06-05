import { useEffect, useState } from 'react'
import Modal from '../ui/Modal'
import * as db from '../../lib/supabase'
import { getInitials } from '../../lib/constants'

export default function ActivityLogModal({ isOpen, onClose, groupId }) {
  const [logs, setLogs] = useState([])
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (!isOpen || !groupId) return

    async function loadLogs() {
      setLoading(true)
      try {
        const { data } = await db.getActivityLogs(groupId)
        setLogs(data || [])
      } catch (err) {
        console.error('Failed to load activity logs:', err)
      } finally {
        setLoading(false)
      }
    }

    loadLogs()
  }, [isOpen, groupId])

  function getActionIcon(actionType) {
    switch (actionType) {
      case 'BILL_CREATE':
        return { icon: 'receipt_long', color: 'var(--color-primary)' }
      case 'BILL_EDIT':
        return { icon: 'edit', color: 'var(--color-secondary)' }
      case 'BILL_DELETE':
        return { icon: 'delete', color: 'var(--color-error)' }
      case 'SETTLED':
        return { icon: 'check_circle', color: '#16a34a' }
      case 'UNSETTLED':
        return { icon: 'unpublished', color: '#e11d48' }
      case 'MEMBER_JOIN':
        return { icon: 'person_add', color: '#0284c7' }
      case 'MEMBER_REMOVE':
        return { icon: 'person_remove', color: 'var(--color-error)' }
      case 'MEMBER_LEAVE':
        return { icon: 'logout', color: 'var(--color-error)' }
      case 'GROUP_CREATE':
        return { icon: 'group_add', color: 'var(--color-primary)' }
      case 'GROUP_UPDATE':
        return { icon: 'settings', color: 'var(--color-secondary)' }
      default:
        return { icon: 'info', color: 'var(--color-secondary)' }
    }
  }

  function formatLogDate(dateString) {
    const date = new Date(dateString)
    return date.toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true
    })
  }

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Activity History" size="md">
      {loading ? (
        <div className="flex justify-center items-center py-12">
          <div className="w-8 h-8 rounded-full border-2 border-surface-container-high border-t-primary-container animate-spin" />
        </div>
      ) : logs.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-12 text-center">
          <span className="material-symbols-outlined text-4xl text-neutral-400 mb-2">history</span>
          <p className="text-neutral-500 font-medium">No actions logged yet</p>
          <p className="text-xs text-neutral-400 mt-1">Actions in this group will appear here</p>
        </div>
      ) : (
        <div
          className="overflow-y-auto pr-1 flex flex-col gap-3"
          style={{ maxHeight: '460px' }}
        >
          {logs.map((log) => {
            const { icon, color } = getActionIcon(log.action_type)
            return (
              <div
                key={log.id}
                className="flex items-start gap-3 p-3 bg-surface-container-low hover:bg-surface-container transition-colors rounded-xl border border-surface-container"
              >
                <div
                  className="w-8 h-8 rounded-full flex items-center justify-center text-white flex-shrink-0"
                  style={{
                    backgroundColor: log.user_id ? 'var(--color-primary)' : 'var(--color-secondary)',
                    fontSize: '11px',
                    fontWeight: 700
                  }}
                >
                  {getInitials(log.username)}
                </div>

                <div className="flex-grow min-w-0">
                  <p className="text-sm font-medium text-neutral-800 leading-snug break-words">
                    {log.description}
                  </p>
                  <p className="text-xs text-neutral-500 mt-1">
                    {formatLogDate(log.created_at)}
                  </p>
                </div>

                <div
                  className="w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0"
                  style={{ backgroundColor: `${color}15`, color }}
                >
                  <span className="material-symbols-outlined" style={{ fontSize: '18px' }}>
                    {icon}
                  </span>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </Modal>
  )
}
