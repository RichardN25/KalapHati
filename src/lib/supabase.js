import { createClient } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

if (!supabaseUrl || !supabaseAnonKey) {
  console.warn(
    '[KalapHati] Supabase credentials not found. ' +
    'Create a .env file with VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.'
  )
}

export const supabase = createClient(
  supabaseUrl || 'https://placeholder.supabase.co',
  supabaseAnonKey || 'placeholder-key'
)

// ============================================================
// HELPERS
// ============================================================

function uid(prefix = '') {
  return prefix + Math.random().toString(36).slice(2, 10)
}

/** Generate a 6-char alphanumeric group join code */
function generateCode() {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'
  let code = ''
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)]
  }
  return code
}

// ============================================================
// USERS
// ============================================================

export async function getUserByUsername(username) {
  const { data, error } = await supabase
    .from('be_users')
    .select('*')
    .eq('username', username.toLowerCase().trim())
    .maybeSingle()
  
  if (error) return { data: null, error }
  return data
    ? { data, error: null }
    : { data: null, error: { message: 'User not found' } }
}

export async function getUserById(id) {
  const { data, error } = await supabase
    .from('be_users')
    .select('*')
    .eq('id', id)
    .maybeSingle()

  if (error) return { data: null, error }
  return data
    ? { data, error: null }
    : { data: null, error: { message: 'User not found' } }
}

export async function getUsersByIds(ids) {
  const { data, error } = await supabase
    .from('be_users')
    .select('*')
    .in('id', ids)
  return { data: data || [], error }
}

export async function createUser({ username, pin }) {
  const normalized = username.toLowerCase().trim()

  // Check if username already exists first
  const { data: existingUser } = await supabase
    .from('be_users')
    .select('*')
    .eq('username', normalized)
    .maybeSingle()

  if (existingUser) {
    if (existingUser.pin) {
      return { data: null, error: { message: 'Username already taken. Please choose another.' } }
    }
    
    // Rename existing dummy account to free up the clean username for the new registration
    const tempUsername = `${normalized} (Dummy)`
    await supabase
      .from('be_users')
      .update({ username: tempUsername })
      .eq('id', existingUser.id)
  }

  // Create a brand-new real account
  const newUser = {
    id: uid('usr_'),
    username: normalized,
    pin: pin || null,
    created_at: new Date().toISOString(),
  }

  const { data, error } = await supabase
    .from('be_users')
    .insert(newUser)
    .select()
    .single()

  return { data, error }
}

export async function updateUserOnboardingStatus(userId, onboardingStatus) {
  const { data, error } = await supabase
    .from('be_users')
    .update({ onboarding_status: onboardingStatus })
    .eq('id', userId)
    .select()
    .single()

  return { data, error }
}

export async function updateUserFavorites(userId, favorites) {
  const { data, error } = await supabase
    .from('be_users')
    .update({ favorites })
    .eq('id', userId)
    .select()
    .single()

  return { data, error }
}

// ============================================================
// GROUPS
// ============================================================

export async function getGroupsByUserId(userId) {
  const { data: members, error: memberError } = await supabase
    .from('be_group_members')
    .select('group_id')
    .eq('user_id', userId)

  if (memberError) return { data: [], error: memberError }
  const groupIds = members ? members.map((m) => m.group_id) : []
  if (groupIds.length === 0) return { data: [], error: null }

  const { data: groups, error: groupError } = await supabase
    .from('be_groups')
    .select('*')
    .in('id', groupIds)

  return { data: groups || [], error: groupError }
}

export async function getGroupById(id) {
  const { data, error } = await supabase
    .from('be_groups')
    .select('*')
    .eq('id', id)
    .maybeSingle()

  if (error) return { data: null, error }
  return data
    ? { data, error: null }
    : { data: null, error: { message: 'Group not found' } }
}

export async function getGroupByCode(code) {
  const { data, error } = await supabase
    .from('be_groups')
    .select('*')
    .eq('code', code.toUpperCase().trim())
    .maybeSingle()

  if (error) return { data: null, error }
  return data
    ? { data, error: null }
    : { data: null, error: { message: 'Invalid group code. Please check and try again.' } }
}

export async function createGroup({ name, icon, iconColor, pin, owner_id }) {
  const newGroup = {
    id: uid('grp_'),
    name: name.trim(),
    icon: icon || 'group',
    iconColor: iconColor || '#ff5f00',
    pin: pin || null,
    code: generateCode(),
    owner_id,
    created_at: new Date().toISOString(),
  }

  const { data, error } = await supabase
    .from('be_groups')
    .insert(newGroup)
    .select()
    .single()

  return { data, error }
}

export async function updateGroup(id, updates) {
  const { data, error } = await supabase
    .from('be_groups')
    .update(updates)
    .eq('id', id)
    .select()
    .single()

  return { data, error }
}

export async function deleteGroup(id) {
  const { error } = await supabase
    .from('be_groups')
    .delete()
    .eq('id', id)

  return { data: { id }, error }
}

// ============================================================
// GROUP MEMBERS
// ============================================================

export async function getGroupMembers(groupId) {
  const { data: members, error } = await supabase
    .from('be_group_members')
    .select('*, be_users(username, pin)')
    .eq('group_id', groupId)

  if (error) return { data: [], error }

  const enriched = members.map((m) => ({
    id: m.id,
    group_id: m.group_id,
    user_id: m.user_id,
    joined_at: m.joined_at,
    username: m.be_users?.username || 'Unknown',
    is_offline: !m.be_users?.pin,
  }))

  return { data: enriched, error: null }
}

export async function addGroupMember({ group_id, user_id }) {
  // Check duplicate membership
  const alreadyJoined = await isMember(group_id, user_id)
  if (alreadyJoined) {
    return { data: null, error: { message: 'Already a member of this group.' } }
  }

  const newMember = {
    id: uid('mem_'),
    group_id,
    user_id,
    joined_at: new Date().toISOString(),
  }

  const { data, error } = await supabase
    .from('be_group_members')
    .insert(newMember)
    .select()
    .single()

  return { data, error }
}

export async function removeGroupMember({ group_id, user_id }) {
  const { error } = await supabase
    .from('be_group_members')
    .delete()
    .eq('group_id', group_id)
    .eq('user_id', user_id)

  return { data: { group_id, user_id }, error }
}

export async function isMember(group_id, user_id) {
  const { data } = await supabase
    .from('be_group_members')
    .select('id')
    .eq('group_id', group_id)
    .eq('user_id', user_id)
    .maybeSingle()

  return !!data
}

// ============================================================
// BILLS & EXPENSES
// ============================================================

export async function getBillsByGroupId(groupId) {
  // Fetch bills with payer username relationship
  const { data: bills, error: billsError } = await supabase
    .from('be_bills')
    .select('*, be_users!be_bills_paid_by_fkey(username)')
    .eq('group_id', groupId)

  if (billsError) return { data: [], error: billsError }
  if (!bills || bills.length === 0) return { data: [], error: null }

  const billIds = bills.map((b) => b.id)

  // Fetch all items for these bills
  const { data: items, error: itemsError } = await supabase
    .from('be_bill_items')
    .select('*')
    .in('bill_id', billIds)

  if (itemsError) return { data: [], error: itemsError }

  // Fetch all settlements for these bills
  const { data: settlements, error: settlementsError } = await supabase
    .from('be_settlements')
    .select('*')
    .in('bill_id', billIds)

  if (settlementsError) return { data: [], error: settlementsError }

  const enriched = bills.map((bill) => {
    const billItems = items.filter((i) => i.bill_id === bill.id)
    const billSettlements = settlements.filter((s) => s.bill_id === bill.id)

    return {
      ...bill,
      payer_name: bill.be_users?.username || 'Unknown',
      items: billItems,
      settlements: billSettlements,
      total_amount: billItems.reduce((sum, item) => sum + item.price, 0),
    }
  })

  // Sort by created_at descending
  enriched.sort((a, b) => new Date(b.created_at) - new Date(a.created_at))

  return { data: enriched, error: null }
}

export async function getBillsByUserId(userId) {
  // Fetch group IDs the user belongs to
  const { data: memberships, error: memberError } = await supabase
    .from('be_group_members')
    .select('group_id')
    .eq('user_id', userId)

  if (memberError) return { data: [], error: memberError }
  const groupIds = memberships ? memberships.map((m) => m.group_id) : []
  if (groupIds.length === 0) return { data: [], error: null }

  // Fetch groups
  const { data: groups } = await supabase
    .from('be_groups')
    .select('id, name')
    .in('id', groupIds)

  // Fetch bills
  const { data: bills, error: billsError } = await supabase
    .from('be_bills')
    .select('*, be_users!be_bills_paid_by_fkey(username)')
    .in('group_id', groupIds)

  if (billsError) return { data: [], error: billsError }
  if (!bills || bills.length === 0) return { data: [], error: null }

  const billIds = bills.map((b) => b.id)

  // Fetch items
  const { data: items } = await supabase
    .from('be_bill_items')
    .select('*')
    .in('bill_id', billIds)

  // Fetch settlements
  const { data: settlements } = await supabase
    .from('be_settlements')
    .select('*')
    .in('bill_id', billIds)

  const enriched = bills.map((bill) => {
    const group = groups?.find((g) => g.id === bill.group_id)
    const billItems = items?.filter((i) => i.bill_id === bill.id) || []
    const billSettlements = settlements?.filter((s) => s.bill_id === bill.id) || []

    return {
      ...bill,
      group_name: group?.name || 'Unknown Group',
      payer_name: bill.be_users?.username || 'Unknown',
      items: billItems,
      settlements: billSettlements,
      total_amount: billItems.reduce((sum, item) => sum + item.price, 0),
    }
  })

  enriched.sort((a, b) => new Date(b.created_at) - new Date(a.created_at))

  return { data: enriched, error: null }
}

export async function createBillWithItems({ group_id, title, notes, paid_by, created_by, items }) {
  const billId = uid('bil_')

  const newBill = {
    id: billId,
    group_id,
    title: title.trim(),
    notes: notes?.trim() || null,
    paid_by,
    created_by,
    created_at: new Date().toISOString(),
  }

  const { error: billError } = await supabase
    .from('be_bills')
    .insert(newBill)

  if (billError) return { data: null, error: billError }

  const newItems = items.map((item) => ({
    id: uid('itm_'),
    bill_id: billId,
    name: item.name.trim(),
    price: item.price,
    assigned_to: item.assigned_to,
  }))

  const { error: itemsError } = await supabase
    .from('be_bill_items')
    .insert(newItems)

  if (itemsError) return { data: null, error: itemsError }

  return { data: newBill, error: null }
}

export async function updateBillWithItems(billId, { title, notes, paid_by, items }) {
  const { error: updateError } = await supabase
    .from('be_bills')
    .update({
      title: title.trim(),
      notes: notes?.trim() || null,
      paid_by,
    })
    .eq('id', billId)

  if (updateError) return { data: null, error: updateError }

  // Replace items
  const { error: deleteError } = await supabase
    .from('be_bill_items')
    .delete()
    .eq('bill_id', billId)

  if (deleteError) return { data: null, error: deleteError }

  const newItems = items.map((item) => ({
    id: uid('itm_'),
    bill_id: billId,
    name: item.name.trim(),
    price: item.price,
    assigned_to: item.assigned_to,
  }))

  const { error: insertError } = await supabase
    .from('be_bill_items')
    .insert(newItems)

  if (insertError) return { data: null, error: insertError }

  // Clear existing settlements
  await supabase
    .from('be_settlements')
    .delete()
    .eq('bill_id', billId)

  return { data: { id: billId }, error: null }
}

export async function deleteBill(billId) {
  // Cascading deletes handled by foreign key ON DELETE CASCADE automatically
  const { error } = await supabase
    .from('be_bills')
    .delete()
    .eq('id', billId)

  return { data: { id: billId }, error }
}

// ============================================================
// SETTLEMENTS & BALANCES
// ============================================================

export async function getGroupBalances(groupId) {
  const { data: bills, error: billsError } = await supabase
    .from('be_bills')
    .select('id, paid_by')
    .eq('group_id', groupId)

  if (billsError) return { data: [], error: billsError }
  if (!bills || bills.length === 0) return { data: [], error: null }

  const billIds = bills.map((b) => b.id)

  const { data: items } = await supabase
    .from('be_bill_items')
    .select('*')
    .in('bill_id', billIds)

  const { data: settlements } = await supabase
    .from('be_settlements')
    .select('*')
    .in('bill_id', billIds)

  const owes = {}

  bills.forEach((bill) => {
    const payer = bill.paid_by
    const billItems = items?.filter((i) => i.bill_id === bill.id) || []

    const shares = {}
    billItems.forEach((item) => {
      const splitCount = item.assigned_to?.length || 0
      if (splitCount > 0) {
        const splitAmount = item.price / splitCount
        item.assigned_to.forEach((uid) => {
          shares[uid] = (shares[uid] || 0) + splitAmount
        })
      }
    })

    Object.entries(shares).forEach(([debtor, amount]) => {
      if (debtor === payer) return

      const isSettled = settlements?.some(
        (s) => s.bill_id === bill.id && s.user_id === debtor && s.is_settled
      )

      if (!isSettled) {
        if (!owes[debtor]) owes[debtor] = {}
        owes[debtor][payer] = (owes[debtor][payer] || 0) + amount
      }
    })
  })

  const balances = []
  const processed = new Set()

  Object.keys(owes).forEach((debtor) => {
    Object.keys(owes[debtor]).forEach((creditor) => {
      const debtKey = `${debtor}-${creditor}`
      const revKey = `${creditor}-${debtor}`

      if (processed.has(debtKey) || processed.has(revKey)) return

      const aOwesB = owes[debtor][creditor] || 0
      const bOwesA = owes[creditor] ? owes[creditor][debtor] || 0 : 0

      if (aOwesB > bOwesA) {
        balances.push({ from: debtor, to: creditor, amount: aOwesB - bOwesA })
      } else if (bOwesA > aOwesB) {
        balances.push({ from: creditor, to: debtor, amount: bOwesA - aOwesB })
      }

      processed.add(debtKey)
      processed.add(revKey)
    })
  })

  return { data: balances, error: null }
}

export async function getUserBalances(userId) {
  const { data: memberships } = await supabase
    .from('be_group_members')
    .select('group_id')
    .eq('user_id', userId)

  const userGroupIds = memberships ? memberships.map((m) => m.group_id) : []

  let youOwe = 0
  let youAreOwed = 0

  for (const groupId of userGroupIds) {
    const { data: groupBals } = await getGroupBalances(groupId)
    if (groupBals) {
      groupBals.forEach((bal) => {
        if (bal.from === userId) youOwe += bal.amount
        if (bal.to === userId) youAreOwed += bal.amount
      })
    }
  }

  return { data: { youOwe, youAreOwed }, error: null }
}

export async function markBillSettled(billId, userId) {
  const { data: existing } = await supabase
    .from('be_settlements')
    .select('id')
    .eq('bill_id', billId)
    .eq('user_id', userId)
    .maybeSingle()

  if (existing) {
    const { error } = await supabase
      .from('be_settlements')
      .update({ is_settled: true, settled_at: new Date().toISOString() })
      .eq('id', existing.id)
    return { data: !error, error }
  } else {
    const { error } = await supabase
      .from('be_settlements')
      .insert({
        id: uid('set_'),
        bill_id: billId,
        user_id: userId,
        is_settled: true,
        settled_at: new Date().toISOString(),
      })
    return { data: !error, error }
  }
}

export async function markBillUnsettled(billId, userId) {
  const { error } = await supabase
    .from('be_settlements')
    .update({ is_settled: false, settled_at: null })
    .eq('bill_id', billId)
    .eq('user_id', userId)

  return { data: !error, error }
}

export async function getSettlementsByGroupId(groupId) {
  const { data: bills } = await supabase
    .from('be_bills')
    .select('id')
    .eq('group_id', groupId)

  const billIds = bills ? bills.map((b) => b.id) : []
  if (billIds.length === 0) return { data: [], error: null }

  const { data, error } = await supabase
    .from('be_settlements')
    .select('*')
    .in('bill_id', billIds)

  return { data: data || [], error }
}

// ============================================================
// ACTIVITY LOGS
// ============================================================

export async function logActivity({ group_id, user_id, action_type, description }) {
  const { data, error } = await supabase
    .from('be_activity_logs')
    .insert({
      id: uid('act_'),
      group_id,
      user_id,
      action_type,
      description,
      created_at: new Date().toISOString()
    })
    .select()
    .single()

  return { data, error }
}

export async function getActivityLogs(groupId) {
  const { data, error } = await supabase
    .from('be_activity_logs')
    .select('*, be_users(username)')
    .eq('group_id', groupId)
    .order('created_at', { ascending: false })

  if (error) return { data: [], error }

  const enriched = (data || []).map((log) => ({
    ...log,
    username: log.be_users?.username || 'Unknown User'
  }))

  return { data: enriched, error: null }
}

// ============================================================
// AI SCAN RATE LIMITING (DATABASE PERSISTED)
// ============================================================

const AI_MIN_COOLDOWN_MS = 6000 // 6 seconds cooldown between scans
const AI_WINDOW_MS = 10 * 60 * 1000 // 10 minutes window
const AI_MAX_SCANS_PER_WINDOW = 5 // Max 5 scans per 10 minutes

export async function checkDbAiRateLimit(userId) {
  if (!userId) return { allowed: true }

  try {
    const tenMinsAgo = new Date(Date.now() - AI_WINDOW_MS).toISOString()

    const { data: logs, error } = await supabase
      .from('be_activity_logs')
      .select('created_at')
      .eq('user_id', userId)
      .eq('action_type', 'ai_scan')
      .gte('created_at', tenMinsAgo)
      .order('created_at', { ascending: true })

    if (error || !logs) {
      return { allowed: true }
    }

    const now = Date.now()

    // 1. Check minimum 6 second cooldown from most recent scan
    if (logs.length > 0) {
      const mostRecentTime = new Date(logs[logs.length - 1].created_at).getTime()
      const timeSinceLast = now - mostRecentTime
      if (timeSinceLast < AI_MIN_COOLDOWN_MS) {
        const secondsLeft = Math.ceil((AI_MIN_COOLDOWN_MS - timeSinceLast) / 1000)
        return {
          allowed: false,
          error: `Please wait ${secondsLeft} second${secondsLeft > 1 ? 's' : ''} before scanning another receipt.`
        }
      }
    }

    // 2. Check maximum scans per 10-minute window
    if (logs.length >= AI_MAX_SCANS_PER_WINDOW) {
      const oldestInWindow = new Date(logs[0].created_at).getTime()
      const minutesLeft = Math.ceil((AI_WINDOW_MS - (now - oldestInWindow)) / 60000)
      return {
        allowed: false,
        error: `AI scan limit reached (${AI_MAX_SCANS_PER_WINDOW} scans per 10 mins). Please wait ${minutesLeft} minute${minutesLeft > 1 ? 's' : ''} before trying again.`
      }
    }

    return { allowed: true }
  } catch (err) {
    return { allowed: true }
  }
}

export async function recordDbAiScan(userId, groupId = null) {
  if (!userId) return

  try {
    await supabase
      .from('be_activity_logs')
      .insert({
        id: uid('act_'),
        group_id: groupId || null,
        user_id: userId,
        action_type: 'ai_scan',
        description: 'Scanned physical receipt with Gemini AI',
        created_at: new Date().toISOString()
      })
  } catch (err) {
    console.error('Failed to record DB AI scan:', err)
  }
}


