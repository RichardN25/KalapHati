import { useEffect } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import { useGroups } from '../../context/GroupsContext'
import * as db from '../../lib/supabase'

/**
 * JoinPage — Handles group joining via invite URL: /join/:code
 * 
 * - If user is not authenticated, stores the code in sessionStorage and redirects to /login.
 * - If user is authenticated, calls joinGroup(code) and redirects to the group's detail page.
 */
export default function JoinPage() {
  const { code } = useParams()
  const { isAuthenticated, loading: authLoading } = useAuth()
  const { joinGroup } = useGroups()
  const navigate = useNavigate()

  useEffect(() => {
    if (authLoading) return

    if (!isAuthenticated) {
      // Save code for after login
      sessionStorage.setItem('pending_join_code', code)
      navigate('/login', { replace: true })
      return
    }

    async function performJoin() {
      try {
        const group = await joinGroup(code)
        navigate(`/groups/${group.id}`, { replace: true })
      } catch (err) {
        // If already a member, gracefully redirect them to the group detail page
        if (err.message?.includes('already a member')) {
          try {
            const { data: group } = await db.getGroupByCode(code)
            if (group) {
              navigate(`/groups/${group.id}`, { replace: true })
              return
            }
          } catch (e) {
            console.error(e)
          }
        }
        alert(err.message || 'Failed to join group.')
        navigate('/dashboard', { replace: true })
      }
    }

    performJoin()
  }, [code, isAuthenticated, authLoading, joinGroup, navigate])

  return (
    <div className="min-h-screen flex items-center justify-center bg-background">
      <div className="flex flex-col items-center gap-4 animate-fade-in">
        <div className="w-12 h-12 rounded-full border-3 border-surface-container-high border-t-primary-container animate-spin" />
        <p className="text-body-md text-secondary">Joining circle...</p>
      </div>
    </div>
  )
}
