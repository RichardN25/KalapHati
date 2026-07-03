import { createContext, useContext, useState, useCallback, useEffect, useRef } from 'react'
import { useAuth } from './AuthContext'
import * as db from '../lib/supabase'

const GroupsContext = createContext(null)

export function GroupsProvider({ children }) {
  const { user, updateFavorites } = useAuth()
  const [groups, setGroups] = useState([])
  const [loading, setLoading] = useState(false)
  const lastFetchedRef = useRef(0)

  const favorites = user?.favorites || []

  const toggleFavorite = useCallback((groupId) => {
    if (!user?.id) return
    const currentFavorites = user?.favorites || []
    const updated = currentFavorites.includes(groupId)
      ? currentFavorites.filter((id) => id !== groupId)
      : [...currentFavorites, groupId]
    updateFavorites(updated)
  }, [user?.id, user?.favorites, updateFavorites])

  /** Load all groups the current user belongs to */
  const fetchGroups = useCallback(async (force = false) => {
    if (!user?.id) return
    const now = Date.now()
    if (!force && now - lastFetchedRef.current < 4000) {
      return
    }

    const showLoader = groups.length === 0
    if (showLoader) setLoading(true)
    try {
      const { data } = await db.getGroupsByUserId(user.id)
      setGroups(data || [])
      lastFetchedRef.current = now
    } finally {
      if (showLoader) setLoading(false)
    }
  }, [user?.id, groups.length])

  // Reset context state when user logs out or switches accounts
  useEffect(() => {
    setGroups([])
    setLoading(false)
    lastFetchedRef.current = 0
  }, [user?.id])

  // Listen to Supabase Realtime events to sync database in real-time
  useEffect(() => {
    if (!user?.id) return

    const channel = db.supabase
      .channel(`groups-context-realtime-${user.id}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public' },
        () => {
          fetchGroups(true)
        }
      )
      .subscribe()

    return () => {
      db.supabase.removeChannel(channel)
    }
  }, [fetchGroups, user?.id])

  /** Create a new group and auto-add the creator as a member */
  const createGroup = useCallback(
    async ({ name, icon, iconColor, pin }) => {
      if (!user?.id) return
      const { data: group, error } = await db.createGroup({
        name,
        icon,
        iconColor,
        pin: pin || null,
        owner_id: user.id,
      })
      if (error) throw new Error(error.message)

      // Owner is automatically a member
      await db.addGroupMember({ group_id: group.id, user_id: user.id })

      // Log activity
      await db.logActivity({
        group_id: group.id,
        user_id: user.id,
        action_type: 'GROUP_CREATE',
        description: `${user.username} created the group '${group.name}'`
      })

      setGroups((prev) => [...prev, group])
      return group
    },
    [user?.id, user?.username]
  )

  /** Join an existing group via its 6-char invite code */
  const joinGroup = useCallback(
    async (code, pin = null) => {
      if (!user?.id) return
      const { data: group, error } = await db.getGroupByCode(code)
      if (error || !group) throw new Error('Invalid group code. Please check and try again.')

      const alreadyMember = await db.isMember(group.id, user.id)
      if (alreadyMember) throw new Error('You are already a member of this group.')

      // PIN Validation
      if (group.pin) {
        if (!pin) {
          throw new Error('PIN_REQUIRED')
        }
        if (group.pin !== pin) {
          throw new Error('Incorrect PIN. Please try again.')
        }
      }

      const { error: memberError } = await db.addGroupMember({
        group_id: group.id,
        user_id: user.id,
      })
      if (memberError) throw new Error(memberError.message)

      // Log activity
      await db.logActivity({
        group_id: group.id,
        user_id: user.id,
        action_type: 'MEMBER_JOIN',
        description: `${user.username} joined the group using an invite code`
      })

      setGroups((prev) => [...prev, group])
      return group
    },
    [user?.id, user?.username]
  )

  /** Remove the current user from a group */
  const leaveGroup = useCallback(
    async (groupId) => {
      if (!user?.id) return
      // Log activity
      await db.logActivity({
        group_id: groupId,
        user_id: user.id,
        action_type: 'MEMBER_LEAVE',
        description: `${user.username} left the group`
      })

      await db.removeGroupMember({ group_id: groupId, user_id: user.id })
      setGroups((prev) => prev.filter((g) => g.id !== groupId))
    },
    [user?.id, user?.username]
  )

  /** Group owner removes another member */
  const removeMember = useCallback(async (groupId, targetUserId) => {
    // Look up username of targetUserId
    const { data: targetUser } = await db.getUserById(targetUserId)
    const targetUsername = targetUser?.username || 'Someone'

    // Log activity
    await db.logActivity({
      group_id: groupId,
      user_id: user?.id,
      action_type: 'MEMBER_REMOVE',
      description: `${user?.username || 'Someone'} removed ${targetUsername} from the group`
    })

    const { error } = await db.removeGroupMember({
      group_id: groupId,
      user_id: targetUserId,
    })
    if (error) throw new Error(error.message)
  }, [user?.id, user?.username])

  /** Group owner deletes the entire group */
  const deleteGroup = useCallback(async (groupId) => {
    await db.deleteGroup(groupId)
    setGroups((prev) => prev.filter((g) => g.id !== groupId))
  }, [])

  return (
    <GroupsContext.Provider
      value={{
        groups,
        loading,
        favorites,
        toggleFavorite,
        fetchGroups,
        createGroup,
        joinGroup,
        leaveGroup,
        removeMember,
        deleteGroup,
      }}
    >
      {children}
    </GroupsContext.Provider>
  )
}

export function useGroups() {
  const context = useContext(GroupsContext)
  if (!context) throw new Error('useGroups must be used within a GroupsProvider')
  return context
}
