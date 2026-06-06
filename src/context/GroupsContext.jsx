import { createContext, useContext, useState, useCallback, useEffect } from 'react'
import { useAuth } from './AuthContext'
import * as db from '../lib/supabase'

const GroupsContext = createContext(null)

export function GroupsProvider({ children }) {
  const { user } = useAuth()
  const [groups, setGroups] = useState([])
  const [loading, setLoading] = useState(false)
  const [favorites, setFavorites] = useState([])

  // Load favorites from localStorage when user changes
  useEffect(() => {
    if (!user?.id) {
      setFavorites([])
      return
    }
    try {
      const stored = localStorage.getItem(`kalaphati_favorites_${user.id}`)
      setFavorites(stored ? JSON.parse(stored) : [])
    } catch {
      setFavorites([])
    }
  }, [user])

  const toggleFavorite = useCallback((groupId) => {
    if (!user?.id) return
    setFavorites((prev) => {
      const updated = prev.includes(groupId)
        ? prev.filter((id) => id !== groupId)
        : [...prev, groupId]
      localStorage.setItem(`kalaphati_favorites_${user.id}`, JSON.stringify(updated))
      return updated
    })
  }, [user])

  /** Load all groups the current user belongs to */
  const fetchGroups = useCallback(async () => {
    if (!user) return
    setLoading(true)
    try {
      const { data } = await db.getGroupsByUserId(user.id)
      setGroups(data || [])
    } finally {
      setLoading(false)
    }
  }, [user])

  // Listen to Supabase Realtime events to sync database in real-time
  useEffect(() => {
    if (!user?.id) return

    const channel = db.supabase
      .channel(`groups-context-realtime-${user.id}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public' },
        () => {
          fetchGroups()
        }
      )
      .subscribe()

    return () => {
      db.supabase.removeChannel(channel)
    }
  }, [fetchGroups, user])

  /** Create a new group and auto-add the creator as a member */
  const createGroup = useCallback(
    async ({ name, icon, iconColor, pin }) => {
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
    [user]
  )

  /** Join an existing group via its 6-char invite code */
  const joinGroup = useCallback(
    async (code, pin = null) => {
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
    [user]
  )

  /** Remove the current user from a group */
  const leaveGroup = useCallback(
    async (groupId) => {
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
    [user]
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
  }, [user])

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
