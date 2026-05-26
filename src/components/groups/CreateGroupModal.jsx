import { useState } from 'react'
import Modal from '../ui/Modal'
import { useGroups } from '../../context/GroupsContext'
import { GROUP_ICONS } from '../../lib/constants'

/**
 * CreateGroupModal — matches Stitch "create_group_modal_kinetic_finance" screen.
 * Fields: Group Name, Group Icon picker, optional Group PIN.
 */
export default function CreateGroupModal({ isOpen, onClose, onSuccess }) {
  const { createGroup } = useGroups()
  const [name, setName] = useState('')
  const [selectedIcon, setSelectedIcon] = useState(GROUP_ICONS[0])
  const [pin, setPin] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  function resetAndClose() {
    setName('')
    setSelectedIcon(GROUP_ICONS[0])
    setPin('')
    setError('')
    onClose()
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')

    if (!name.trim()) {
      setError('Group name is required.')
      return
    }
    if (name.trim().length < 2) {
      setError('Group name must be at least 2 characters.')
      return
    }
    if (pin && (pin.length !== 4 || !/^\d{4}$/.test(pin))) {
      setError('Group PIN must be exactly 4 digits.')
      return
    }

    setLoading(true)
    try {
      const group = await createGroup({
        name: name.trim(),
        icon: selectedIcon.icon,
        iconColor: selectedIcon.color,
        pin: pin || null,
      })
      resetAndClose()
      onSuccess?.(group)
    } catch (err) {
      setError(err.message || 'Failed to create group.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <Modal isOpen={isOpen} onClose={resetAndClose} title="Create Group" size="md">
      <p className="modal-subtitle">
        Start a new group to track expenses with friends.
      </p>

      <form onSubmit={handleSubmit} className="modal-form">
        {/* Error */}
        {error && (
          <div className="modal-error-box">
            <span className="material-symbols-outlined">error</span>
            <p>{error}</p>
          </div>
        )}

        {/* Group Name */}
        <div className="modal-field">
          <label className="modal-label">Group Name</label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Weekend in Vegas"
            autoFocus
            className="modal-input"
          />
        </div>

        {/* Icon Picker */}
        <div className="modal-field">
          <label className="modal-label">Group Icon</label>
          <div className="icon-picker-grid">
            {GROUP_ICONS.map((item) => {
              const isSelected = selectedIcon.icon === item.icon
              return (
                <button
                  key={item.icon}
                  type="button"
                  title={item.label}
                  onClick={() => setSelectedIcon(item)}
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

        {/* Group PIN */}
        <div className="modal-field">
          <label className="modal-label">Group PIN (Optional)</label>
          <input
            type="password"
            inputMode="numeric"
            maxLength={4}
            value={pin}
            onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
            placeholder="4-digit PIN"
            className="modal-input"
            style={{ textAlign: 'center', letterSpacing: '0.4em' }}
          />
        </div>

        <div className="border-t border-outline-variant/30 mt-2" />

        {/* Actions */}
        <div className="modal-actions">
          <button type="submit" disabled={loading} className="modal-btn-primary">
            {loading ? 'Creating…' : 'Create Group'}
          </button>
          <button type="button" onClick={resetAndClose} className="modal-btn-outline">
            Cancel
          </button>
        </div>
      </form>
    </Modal>
  )
}
