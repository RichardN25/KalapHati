import { createContext, useContext, useState, useCallback } from 'react'
import * as db from '../lib/supabase'
import { useAuth } from './AuthContext'

const BillsContext = createContext(null)

export function BillsProvider({ children }) {
  const { user } = useAuth()
  const [bills, setBills] = useState([])
  const [groupBalances, setGroupBalances] = useState([])
  const [userBalances, setUserBalances] = useState({ youOwe: 0, youAreOwed: 0 })
  const [loading, setLoading] = useState(false)

  const fetchBills = useCallback(async (groupId) => {
    setLoading(true)
    try {
      const { data } = await db.getBillsByGroupId(groupId)
      setBills(data || [])
    } finally {
      setLoading(false)
    }
  }, [])

  const fetchUserBills = useCallback(async (userId) => {
    setLoading(true)
    try {
      const { data } = await db.getBillsByUserId(userId)
      setBills(data || [])
    } finally {
      setLoading(false)
    }
  }, [])

  const fetchGroupBalances = useCallback(async (groupId) => {
    const { data } = await db.getGroupBalances(groupId)
    setGroupBalances(data || [])
  }, [])

  const fetchUserBalances = useCallback(async (userId) => {
    const { data } = await db.getUserBalances(userId)
    if (data) setUserBalances(data)
  }, [])

  const addBill = useCallback(async (billData) => {
    const { data, error } = await db.createBillWithItems(billData)
    if (error) throw new Error(error.message)
    
    await fetchBills(billData.group_id)
    await fetchGroupBalances(billData.group_id)

    // Log activity
    await db.logActivity({
      group_id: billData.group_id,
      user_id: user?.id,
      action_type: 'BILL_CREATE',
      description: `${user?.username || 'Someone'} logged a new expense '${billData.title}'`
    })

    return data
  }, [fetchBills, fetchGroupBalances, user])

  const updateBill = useCallback(async (billId, billData) => {
    const { data, error } = await db.updateBillWithItems(billId, billData)
    if (error) throw new Error(error.message)
    
    await fetchBills(billData.group_id)
    await fetchGroupBalances(billData.group_id)

    // Log activity
    await db.logActivity({
      group_id: billData.group_id,
      user_id: user?.id,
      action_type: 'BILL_EDIT',
      description: `${user?.username || 'Someone'} updated the expense '${billData.title}'`
    })

    return data
  }, [fetchBills, fetchGroupBalances, user])

  const removeBill = useCallback(async (billId, groupId) => {
    const bill = bills.find(b => b.id === billId)
    const title = bill ? bill.title : 'an expense'

    const { error } = await db.deleteBill(billId)
    if (error) throw new Error(error.message)
    
    setBills(prev => prev.filter(b => b.id !== billId))
    if (groupId) {
      fetchGroupBalances(groupId)

      // Log activity
      await db.logActivity({
        group_id: groupId,
        user_id: user?.id,
        action_type: 'BILL_DELETE',
        description: `${user?.username || 'Someone'} deleted the expense '${title}'`
      })
    }
  }, [fetchGroupBalances, user, bills])

  const markSettled = useCallback(async (billId, userId, groupId) => {
    const { error } = await db.markBillSettled(billId, userId)
    if (error) throw new Error(error.message)
    
    if (groupId) {
      await fetchBills(groupId)
      await fetchGroupBalances(groupId)

      // Log activity
      let targetText = 'their'
      if (userId !== user?.id) {
        const { data: targetUser } = await db.getUserById(userId)
        if (targetUser) targetText = `${targetUser.username}'s`
      }
      
      const bill = bills.find(b => b.id === billId)
      const billTitle = bill ? `'${bill.title}'` : 'an expense'

      await db.logActivity({
        group_id: groupId,
        user_id: user?.id,
        action_type: 'SETTLED',
        description: `${user?.username || 'Someone'} marked ${targetText} balance as settled for ${billTitle}`
      })
    }
  }, [fetchBills, fetchGroupBalances, user, bills])

  const markUnsettled = useCallback(async (billId, userId, groupId) => {
    const { error } = await db.markBillUnsettled(billId, userId)
    if (error) throw new Error(error.message)
    
    if (groupId) {
      await fetchBills(groupId)
      await fetchGroupBalances(groupId)

      // Log activity
      let targetText = 'their'
      if (userId !== user?.id) {
        const { data: targetUser } = await db.getUserById(userId)
        if (targetUser) targetText = `${targetUser.username}'s`
      }
      
      const bill = bills.find(b => b.id === billId)
      const billTitle = bill ? `'${bill.title}'` : 'an expense'

      await db.logActivity({
        group_id: groupId,
        user_id: user?.id,
        action_type: 'UNSETTLED',
        description: `${user?.username || 'Someone'} marked ${targetText} balance as unsettled for ${billTitle}`
      })
    }
  }, [fetchBills, fetchGroupBalances, user, bills])

  return (
    <BillsContext.Provider value={{ 
      bills, groupBalances, userBalances, loading, 
      fetchBills, fetchUserBills, fetchGroupBalances, fetchUserBalances, 
      addBill, updateBill, removeBill, markSettled, markUnsettled 
    }}>
      {children}
    </BillsContext.Provider>
  )
}

export function useBills() {
  const context = useContext(BillsContext)
  if (!context) throw new Error('useBills must be used within a BillsProvider')
  return context
}
