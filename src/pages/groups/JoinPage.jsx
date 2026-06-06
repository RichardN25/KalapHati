import { useEffect, useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import { useGroups } from '../../context/GroupsContext'
import * as db from '../../lib/supabase'

/**
 * JoinPage — Handles group joining via invite URL: /join/:code
 * 
 * - If user is not authenticated, stores the code in sessionStorage and redirects to /login.
 * - If user is authenticated, check if the group is PIN-gated.
 *   - If no PIN, auto-joins immediately and redirects to the group's detail page.
 *   - If PIN-gated, prompts the user to enter the 4-digit PIN to join.
 */
export default function JoinPage() {
  const { code } = useParams()
  const { isAuthenticated, user, loading: authLoading } = useAuth()
  const { joinGroup } = useGroups()
  const navigate = useNavigate()

  const [pinRequired, setPinRequired] = useState(false)
  const [pin, setPin] = useState('')
  const [error, setError] = useState('')
  const [joining, setJoining] = useState(false)
  const [groupInfo, setGroupInfo] = useState(null)
  const [loadingGroup, setLoadingGroup] = useState(true)

  useEffect(() => {
    if (authLoading) return

    if (!isAuthenticated) {
      // Save code for after login
      sessionStorage.setItem('pending_join_code', code)
      navigate('/login', { replace: true })
      return
    }

    async function checkAndJoin() {
      try {
        setLoadingGroup(true)
        const { data: group, error: fetchErr } = await db.getGroupByCode(code)
        if (fetchErr || !group) {
          setError('Invalid group code. Please check and try again.')
          setLoadingGroup(false)
          return
        }

        setGroupInfo(group)
        setLoadingGroup(false)

        const alreadyMember = await db.isMember(group.id, user.id)
        if (alreadyMember) {
          navigate(`/groups/${group.id}`, { replace: true })
          return
        }

        if (group.pin) {
          setPinRequired(true)
        } else {
          setJoining(true)
          const joinedGroup = await joinGroup(code)
          navigate(`/groups/${joinedGroup.id}`, { replace: true })
        }
      } catch (err) {
        setError(err.message || 'Failed to join group.')
        setJoining(false)
        setLoadingGroup(false)
      }
    }

    checkAndJoin()
  }, [code, isAuthenticated, authLoading, joinGroup, navigate, user])

  const handlePinSubmit = async (e) => {
    e.preventDefault()
    setError('')

    const trimmedPin = pin.trim()
    if (trimmedPin.length !== 4) {
      setError('PIN must be exactly 4 digits.')
      return
    }

    setJoining(true)
    try {
      const joinedGroup = await joinGroup(code, trimmedPin)
      navigate(`/groups/${joinedGroup.id}`, { replace: true })
    } catch (err) {
      setError(err.message || 'Failed to join group.')
      setJoining(false)
    }
  }

  if (authLoading || (loadingGroup && !error)) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="flex flex-col items-center gap-4 animate-fade-in">
          <div className="w-12 h-12 rounded-full border-3 border-surface-container-high border-t-primary-container animate-spin" />
          <p className="text-body-md text-secondary">Checking group details...</p>
        </div>
      </div>
    )
  }

  if (error && !pinRequired) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background p-4">
        <div className="db-card max-w-md w-full p-6 text-center flex flex-col items-center gap-6">
          <div className="w-16 h-16 rounded-full bg-error-container flex items-center justify-center text-error">
            <span className="material-symbols-outlined" style={{ fontSize: '32px' }}>error</span>
          </div>
          <div>
            <h3 style={{ fontSize: '20px', fontWeight: 600, color: 'var(--color-on-background)', marginBottom: '8px' }}>
              Cannot Join Group
            </h3>
            <p style={{ fontSize: '14px', color: 'var(--color-secondary)' }}>{error}</p>
          </div>
          <button
            onClick={() => navigate('/dashboard', { replace: true })}
            className="db-btn-primary w-full"
          >
            Go to Dashboard
          </button>
        </div>
      </div>
    )
  }

  if (pinRequired) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background p-4">
        <div className="db-card max-w-md w-full p-6 animate-scale-up">
          <div className="flex flex-col items-center text-center gap-4 mb-6">
            <div className="w-16 h-16 rounded-full bg-primary-fixed flex items-center justify-center text-primary">
              <span className="material-symbols-outlined" style={{ fontSize: '32px' }}>lock</span>
            </div>
            <div>
              <h3 style={{ fontSize: '22px', fontWeight: 600, color: 'var(--color-on-background)' }}>
                PIN Gated Circle
              </h3>
              <p style={{ fontSize: '14px', color: 'var(--color-secondary)', marginTop: '4px' }}>
                You are joining <strong>{groupInfo?.name || 'this group'}</strong>. Please enter the 4-digit security PIN set by the owner.
              </p>
            </div>
          </div>

          <form onSubmit={handlePinSubmit} className="modal-form">
            {error && (
              <div className="modal-error-box">
                <span className="material-symbols-outlined">error</span>
                <p>{error}</p>
              </div>
            )}

            <div className="modal-field">
              <label className="modal-label">Group PIN</label>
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
                disabled={joining}
              />
            </div>

            <div className="modal-actions-row mt-6">
              <button
                type="submit"
                disabled={joining || pin.length !== 4}
                className="modal-btn-primary"
              >
                {joining ? 'Joining...' : 'Verify & Join'}
              </button>
              <button
                type="button"
                onClick={() => navigate('/dashboard', { replace: true })}
                className="modal-btn-outline"
                disabled={joining}
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-background">
      <div className="flex flex-col items-center gap-4 animate-fade-in">
        <div className="w-12 h-12 rounded-full border-3 border-surface-container-high border-t-primary-container animate-spin" />
        <p className="text-body-md text-secondary">Joining circle...</p>
      </div>
    </div>
  )
}
