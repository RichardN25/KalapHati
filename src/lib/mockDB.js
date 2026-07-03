/**
 * mockDB.js — localStorage-based mock database for BillEase.
 *
 * Mirrors the Supabase table schema from PLANNING.md.
 * All functions return { data, error } to match Supabase's response shape,
 * making it trivial to swap in the real Supabase client later.
 *
 * Tables simulated:
 *   be_users, be_groups, be_group_members, be_bills, be_bill_items, be_settlements
 */

const KEYS = {
  USERS: 'be_users',
  GROUPS: 'be_groups',
  MEMBERS: 'be_group_members',
  BILLS: 'be_bills',
  BILL_ITEMS: 'be_bill_items',
  SETTLEMENTS: 'be_settlements',
}

// ---- Helpers ----

function read(key) {
  try {
    return JSON.parse(localStorage.getItem(key) || '[]')
  } catch {
    return []
  }
}

function write(key, data) {
  localStorage.setItem(key, JSON.stringify(data))
}

function uid(prefix = '') {
  return prefix + Math.random().toString(36).slice(2, 10)
}

function now() {
  return new Date().toISOString()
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

/** Simulate network latency so the UI feels realistic */
function delay(ms = 80) {
  return new Promise((res) => setTimeout(res, ms))
}

// ============================================================
// USERS
// ============================================================

export async function getUserByUsername(username) {
  await delay()
  const users = read(KEYS.USERS)
  const user = users.find((u) => u.username === username.toLowerCase().trim())
  return user
    ? { data: user, error: null }
    : { data: null, error: { message: 'User not found' } }
}

export async function getUserById(id) {
  await delay()
  const users = read(KEYS.USERS)
  const user = users.find((u) => u.id === id)
  return user
    ? { data: user, error: null }
    : { data: null, error: { message: 'User not found' } }
}

export async function getUsersByIds(ids) {
  await delay()
  const users = read(KEYS.USERS)
  const result = users.filter((u) => ids.includes(u.id))
  return { data: result, error: null }
}

export async function createUser({ username, pin }) {
  await delay()
  const users = read(KEYS.USERS)
  const normalized = username.toLowerCase().trim()

  const existingIndex = users.findIndex((u) => u.username === normalized)
  if (existingIndex >= 0) {
    const existingUser = users[existingIndex]
    if (existingUser.pin) {
      return { data: null, error: { message: 'Username already taken. Please choose another.' } }
    }
    
    // Rename existing dummy account to free up the clean username for the new registration
    users[existingIndex].username = `${normalized} (Dummy)`
    write(KEYS.USERS, users)
  }

  // Create the brand-new real user
  const newUser = {
    id: uid('usr_'),
    username: normalized,
    pin, // NOTE: hash in production via Supabase Edge Function / RPC
    created_at: now(),
  }

  // Read latest users array again since we renamed in storage
  const currentUsers = read(KEYS.USERS)
  write(KEYS.USERS, [...currentUsers, newUser])
  return { data: newUser, error: null }
}

// ============================================================
// GROUPS
// ============================================================

export async function getGroupsByUserId(userId) {
  await delay()
  const members = read(KEYS.MEMBERS)
  const groups = read(KEYS.GROUPS)
  const userGroupIds = members
    .filter((m) => m.user_id === userId)
    .map((m) => m.group_id)
  const userGroups = groups.filter((g) => userGroupIds.includes(g.id))
  return { data: userGroups, error: null }
}

export async function getGroupById(id) {
  await delay()
  const groups = read(KEYS.GROUPS)
  const group = groups.find((g) => g.id === id)
  return group
    ? { data: group, error: null }
    : { data: null, error: { message: 'Group not found' } }
}

export async function getGroupByCode(code) {
  await delay()
  const groups = read(KEYS.GROUPS)
  const group = groups.find((g) => g.code === code.toUpperCase().trim())
  return group
    ? { data: group, error: null }
    : { data: null, error: { message: 'Invalid group code. Please check and try again.' } }
}

export async function createGroup({ name, icon, iconColor, pin, owner_id }) {
  await delay()
  const groups = read(KEYS.GROUPS)
  const newGroup = {
    id: uid('grp_'),
    name: name.trim(),
    icon: icon || 'group',
    iconColor: iconColor || '#ff5f00',
    pin: pin || null,
    code: generateCode(),
    owner_id,
    created_at: now(),
  }
  write(KEYS.GROUPS, [...groups, newGroup])
  return { data: newGroup, error: null }
}

export async function updateGroup(id, updates) {
  await delay()
  const groups = read(KEYS.GROUPS)
  const index = groups.findIndex((g) => g.id === id)
  if (index === -1) return { data: null, error: { message: 'Group not found' } }
  groups[index] = { ...groups[index], ...updates }
  write(KEYS.GROUPS, groups)
  return { data: groups[index], error: null }
}

export async function deleteGroup(id) {
  await delay()
  const groups = read(KEYS.GROUPS)
  write(KEYS.GROUPS, groups.filter((g) => g.id !== id))
  // Cascade — remove all members
  const members = read(KEYS.MEMBERS)
  write(KEYS.MEMBERS, members.filter((m) => m.group_id !== id))
  return { data: { id }, error: null }
}

// ============================================================
// GROUP MEMBERS
// ============================================================

export async function getGroupMembers(groupId) {
  await delay()
  const members = read(KEYS.MEMBERS)
  const users = read(KEYS.USERS)
  const groupMembers = members.filter((m) => m.group_id === groupId)

  const enriched = groupMembers.map((m) => {
    const user = users.find((u) => u.id === m.user_id)
    return { 
      ...m, 
      username: user?.username || 'Unknown',
      is_offline: !user?.pin,
    }
  })

  return { data: enriched, error: null }
}

export async function addGroupMember({ group_id, user_id }) {
  await delay()
  const members = read(KEYS.MEMBERS)
  if (members.find((m) => m.group_id === group_id && m.user_id === user_id)) {
    return { data: null, error: { message: 'Already a member of this group.' } }
  }
  const newMember = { id: uid('mem_'), group_id, user_id, joined_at: now() }
  write(KEYS.MEMBERS, [...members, newMember])
  return { data: newMember, error: null }
}

export async function removeGroupMember({ group_id, user_id }) {
  await delay()
  const members = read(KEYS.MEMBERS)
  write(
    KEYS.MEMBERS,
    members.filter((m) => !(m.group_id === group_id && m.user_id === user_id))
  )
  return { data: { group_id, user_id }, error: null }
}

export async function isMember(group_id, user_id) {
  const members = read(KEYS.MEMBERS)
  return members.some((m) => m.group_id === group_id && m.user_id === user_id)
}

// ============================================================
// BILLS & EXPENSES (Phase 3)
// ============================================================

export async function getBillsByGroupId(groupId) {
  await delay()
  const bills = read(KEYS.BILLS)
  const items = read(KEYS.BILL_ITEMS)
  const users = read(KEYS.USERS)
  const allSettlements = read(KEYS.SETTLEMENTS)

  const groupBills = bills.filter((b) => b.group_id === groupId)

  // Enrich bills with payer name, item details, and settlements
  const enriched = groupBills.map((bill) => {
    const payer = users.find((u) => u.id === bill.paid_by)
    const billItems = items.filter((i) => i.bill_id === bill.id)
    const billSettlements = allSettlements.filter((s) => s.bill_id === bill.id)
    
    return {
      ...bill,
      payer_name: payer?.username || 'Unknown',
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
  await delay()
  const members = read(KEYS.MEMBERS)
  const groups = read(KEYS.GROUPS)
  const bills = read(KEYS.BILLS)
  const items = read(KEYS.BILL_ITEMS)
  const users = read(KEYS.USERS)
  const allSettlements = read(KEYS.SETTLEMENTS)

  const userGroupIds = members
    .filter((m) => m.user_id === userId)
    .map((m) => m.group_id)

  const userBills = bills.filter((b) => userGroupIds.includes(b.group_id))

  const enriched = userBills.map((bill) => {
    const group = groups.find(g => g.id === bill.group_id)
    const payer = users.find((u) => u.id === bill.paid_by)
    const billItems = items.filter((i) => i.bill_id === bill.id)
    const billSettlements = allSettlements.filter((s) => s.bill_id === bill.id)
    return {
      ...bill,
      group_name: group?.name || 'Unknown Group',
      payer_name: payer?.username || 'Unknown',
      items: billItems,
      settlements: billSettlements,
      total_amount: billItems.reduce((sum, item) => sum + item.price, 0),
    }
  })

  enriched.sort((a, b) => new Date(b.created_at) - new Date(a.created_at))

  return { data: enriched, error: null }
}

export async function createBillWithItems({ group_id, title, notes, paid_by, created_by, items }) {
  await delay()
  const bills = read(KEYS.BILLS)
  const allItems = read(KEYS.BILL_ITEMS)

  // Create the bill
  const newBill = {
    id: uid('bil_'),
    group_id,
    title: title.trim(),
    notes: notes?.trim() || null,
    paid_by,
    created_by,
    created_at: now(),
  }

  // Create the items
  const newItems = items.map(item => ({
    id: uid('itm_'),
    bill_id: newBill.id,
    name: item.name.trim(),
    price: item.price,
    assigned_to: item.assigned_to // Array of user IDs
  }))

  write(KEYS.BILLS, [...bills, newBill])
  write(KEYS.BILL_ITEMS, [...allItems, ...newItems])

  return { data: newBill, error: null }
}

export async function updateBillWithItems(billId, { title, notes, paid_by, items }) {
  await delay()
  const bills = read(KEYS.BILLS)
  let allItems = read(KEYS.BILL_ITEMS)

  const billIndex = bills.findIndex(b => b.id === billId)
  if (billIndex === -1) return { data: null, error: { message: 'Bill not found' } }

  // Update bill
  bills[billIndex] = {
    ...bills[billIndex],
    title: title.trim(),
    notes: notes?.trim() || null,
    paid_by,
  }

  // Replace items completely
  allItems = allItems.filter(i => i.bill_id !== billId)
  
  const newItems = items.map(item => ({
    id: uid('itm_'),
    bill_id: billId,
    name: item.name.trim(),
    price: item.price,
    assigned_to: item.assigned_to
  }))

  write(KEYS.BILLS, bills)
  write(KEYS.BILL_ITEMS, [...allItems, ...newItems])
  
  // Clear settlements since the bill amounts changed
  const allSettlements = read(KEYS.SETTLEMENTS)
  write(KEYS.SETTLEMENTS, allSettlements.filter(s => s.bill_id !== billId))

  return { data: bills[billIndex], error: null }
}

export async function deleteBill(billId) {
  await delay()
  const bills = read(KEYS.BILLS)
  const items = read(KEYS.BILL_ITEMS)
  const settlements = read(KEYS.SETTLEMENTS)
  
  write(KEYS.BILLS, bills.filter((b) => b.id !== billId))
  write(KEYS.BILL_ITEMS, items.filter((i) => i.bill_id !== billId))
  write(KEYS.SETTLEMENTS, settlements.filter((s) => s.bill_id !== billId))
  
  return { data: { id: billId }, error: null }
}

// ============================================================
// SETTLEMENTS & BALANCES (Phase 4)
// ============================================================

export async function getGroupBalances(groupId) {
  await delay()
  const bills = read(KEYS.BILLS).filter(b => b.group_id === groupId)
  const items = read(KEYS.BILL_ITEMS)
  const settlements = read(KEYS.SETTLEMENTS)
  
  // Matrix: owes[debtor][creditor] = amount
  const owes = {}

  bills.forEach(bill => {
    const payer = bill.paid_by
    const billItems = items.filter(i => i.bill_id === bill.id)
    
    // Calculate each person's share for this bill
    const shares = {}
    billItems.forEach(item => {
      const splitCount = item.assigned_to.length
      if (splitCount > 0) {
        const splitAmount = item.price / splitCount
        item.assigned_to.forEach(uid => {
          shares[uid] = (shares[uid] || 0) + splitAmount
        })
      }
    })

    // Apply debts for unsettled shares
    Object.entries(shares).forEach(([debtor, amount]) => {
      if (debtor === payer) return // You don't owe yourself
      
      // Check if settled
      const isSettled = settlements.some(s => s.bill_id === bill.id && s.user_id === debtor && s.is_settled)
      
      if (!isSettled) {
        if (!owes[debtor]) owes[debtor] = {}
        owes[debtor][payer] = (owes[debtor][payer] || 0) + amount
      }
    })
  })

  // Simplify debts (if A owes B 50 and B owes A 20, then A owes B 30)
  const balances = []
  const processed = new Set()

  Object.keys(owes).forEach(debtor => {
    Object.keys(owes[debtor]).forEach(creditor => {
      const debtKey = `${debtor}-${creditor}`
      const revKey = `${creditor}-${debtor}`
      
      if (processed.has(debtKey) || processed.has(revKey)) return
      
      const aOwesB = owes[debtor][creditor] || 0
      const bOwesA = owes[creditor] ? (owes[creditor][debtor] || 0) : 0
      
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
  await delay()
  // Just calculate all group balances and combine them for this user
  const members = read(KEYS.MEMBERS)
  const userGroupIds = members.filter(m => m.user_id === userId).map(m => m.group_id)
  
  let youOwe = 0
  let youAreOwed = 0

  for (const groupId of userGroupIds) {
    const { data: groupBals } = await getGroupBalances(groupId)
    groupBals.forEach(bal => {
      if (bal.from === userId) youOwe += bal.amount
      if (bal.to === userId) youAreOwed += bal.amount
    })
  }

  return { data: { youOwe, youAreOwed }, error: null }
}

export async function markBillSettled(billId, userId) {
  await delay()
  const settlements = read(KEYS.SETTLEMENTS)
  const existingIndex = settlements.findIndex(s => s.bill_id === billId && s.user_id === userId)
  
  if (existingIndex >= 0) {
    settlements[existingIndex].is_settled = true
    settlements[existingIndex].settled_at = now()
  } else {
    settlements.push({
      id: uid('set_'),
      bill_id: billId,
      user_id: userId,
      is_settled: true,
      settled_at: now()
    })
  }
  
  write(KEYS.SETTLEMENTS, settlements)
  return { data: true, error: null }
}

export async function markBillUnsettled(billId, userId) {
  await delay()
  const settlements = read(KEYS.SETTLEMENTS)
  const existingIndex = settlements.findIndex(s => s.bill_id === billId && s.user_id === userId)
  
  if (existingIndex >= 0) {
    settlements[existingIndex].is_settled = false
    settlements[existingIndex].settled_at = null
  }
  
  write(KEYS.SETTLEMENTS, settlements)
  return { data: true, error: null }
}

export async function getSettlementsByGroupId(groupId) {
  await delay()
  // Join bills and settlements
  const bills = read(KEYS.BILLS).filter(b => b.group_id === groupId)
  const billIds = bills.map(b => b.id)
  const settlements = read(KEYS.SETTLEMENTS).filter(s => billIds.includes(s.bill_id))
  return { data: settlements, error: null }
}
