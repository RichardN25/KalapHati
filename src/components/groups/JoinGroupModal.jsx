import { useState } from 'react'
import Modal from '../ui/Modal'
import { useGroups } from '../../context/GroupsContext'

/**
 * JoinGroupModal — matches Stitch "join_group_modal_splitequity" screen.
 * User enters the 6-char group code to join.
 */
export default function JoinGroupModal({ isOpen, onClose, onSuccess }) {
  const { joinGroup } = useGroups()
  const [code, setCode] = useState('')
  const [pin, setPin] = useState('')
  const [pinRequired, setPinRequired] = useState(false)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  function resetAndClose() {
    setCode('')
    setPin('')
    setPinRequired(false)
    setError('')
    onClose()
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')

    const trimmed = code.trim().toUpperCase()
    if (trimmed.length !== 6) {
      setError('Group code must be exactly 6 characters.')
      return
    }

    if (pinRequired) {
      const trimmedPin = pin.trim()
      if (trimmedPin.length !== 4) {
        setError('Group PIN must be exactly 4 digits.')
        return
      }
    }

    setLoading(true)
    try {
      const group = await joinGroup(trimmed, pinRequired ? pin : null)
      resetAndClose()
      onSuccess?.(group)
    } catch (err) {
      if (err.message === 'PIN_REQUIRED') {
        setPinRequired(true)
        setError('')
      } else {
        setError(err.message || 'Failed to join group.')
      }
    } finally {
      setLoading(false)
    }
  }

  return (
    <Modal isOpen={isOpen} onClose={resetAndClose} size="md">
      <div className="join-group-icon">
        <span className="material-symbols-outlined">group_add</span>
      </div>

      <p className="join-group-subtitle">
        Enter the unique 6-character code shared by your friends to instantly join their expense group.
      </p>

      <form onSubmit={handleSubmit} className="modal-form">
        {/* Error */}
        {error && (
          <div className="modal-error-box">
            <span className="material-symbols-outlined">error</span>
            <p>{error}</p>
          </div>
        )}

        {/* Code input */}
        <div className="modal-field">
          <label className="modal-label">Group Code</label>
          <input
            type="text"
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
            placeholder="E.G. AB12CD"
            maxLength={6}
            autoFocus
            className="modal-input join-input"
            disabled={pinRequired}
          />
        </div>

        {pinRequired && (
          <div className="modal-field animate-slide-down">
            <label className="modal-label">Group PIN Required</label>
            <input
              type="password"
              inputMode="numeric"
              maxLength={4}
              value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
              placeholder="4-digit PIN"
              autoFocus
              className="modal-input"
              style={{ textAlign: 'center', letterSpacing: '0.4em' }}
            />
          </div>
        )}

        {/* Info note */}
        <div className="join-info-box">
          <span className="material-symbols-outlined">info</span>
          <p>
            Codes are case-insensitive. Ask your group owner to share their invite link or code.
          </p>
        </div>

        {/* Actions - specific to Join Group layout side by side */}
        <div className="modal-actions-row">
          <button
            type="submit"
            disabled={loading || code.length !== 6 || (pinRequired && pin.length !== 4)}
            className="modal-btn-primary"
          >
            {loading ? 'Joining…' : 'Join Group'}
          </button>
          <button
            type="button"
            onClick={resetAndClose}
            className="modal-btn-outline"
          >
            Cancel
          </button>
        </div>
      </form>
    </Modal>
  )
}
