import { createContext, useContext, useState, useCallback } from 'react'
import * as db from '../lib/supabase'

const BillsContext = createContext(null)

export function BillsProvider({ children }) {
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
    
    // We need to fetch again to get the enriched bill with payer_name etc.
    // Or we could just fetch all bills again to be safe.
    await fetchBills(billData.group_id)
    await fetchGroupBalances(billData.group_id)
    return data
  }, [fetchBills, fetchGroupBalances])

  const updateBill = useCallback(async (billId, billData) => {
    const { data, error } = await db.updateBillWithItems(billId, billData)
    if (error) throw new Error(error.message)
    
    await fetchBills(billData.group_id)
    await fetchGroupBalances(billData.group_id)
    return data
  }, [fetchBills, fetchGroupBalances])

  const removeBill = useCallback(async (billId, groupId) => {
    const { error } = await db.deleteBill(billId)
    if (error) throw new Error(error.message)
    
    setBills(prev => prev.filter(b => b.id !== billId))
    if (groupId) fetchGroupBalances(groupId)
  }, [fetchGroupBalances])

  const markSettled = useCallback(async (billId, userId, groupId) => {
    const { error } = await db.markBillSettled(billId, userId)
    if (error) throw new Error(error.message)
    
    // Refresh the current group bills to get updated settlements
    if (groupId) {
      await fetchBills(groupId)
      await fetchGroupBalances(groupId)
    }
  }, [fetchBills, fetchGroupBalances])

  const markUnsettled = useCallback(async (billId, userId, groupId) => {
    const { error } = await db.markBillUnsettled(billId, userId)
    if (error) throw new Error(error.message)
    
    if (groupId) {
      await fetchBills(groupId)
      await fetchGroupBalances(groupId)
    }
  }, [fetchBills, fetchGroupBalances])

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
