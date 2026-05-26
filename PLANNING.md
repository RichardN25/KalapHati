# KalapHati — Project Document

**Version:** 1.2
**Date:** May 9, 2026
**Status:** Planning Phase

---

## 1. Project Overview

**BillEase** is a lightweight bill-splitting web application designed for groups of people who want to track and split shared expenses fairly. Users create an account using just a **username and PIN** — no email, no complex passwords. They can create or join groups, add itemized bills, assign items to specific people, and view a summary of who owes whom.

> *(Note: "BillEase" is just a placeholder name. Feel free to rename it.)*

---

## 2. Goals & Objectives

- Provide a **fast, low-friction** bill-splitting experience — username + PIN lang, no email required
- Support both **equal splitting** and **per-item assignment** for more accurate cost breakdowns
- Allow **real-time collaboration** within a group so all members see the same data
- Store all data on **Supabase** for cross-device access and persistence
- Be fully accessible via **any modern browser** on both mobile and desktop

---

## 3. Target Users

- Friend groups splitting restaurant bills
- Housemates tracking shared household expenses
- Travelers splitting trip costs
- Anyone who needs a quick, no-fuss bill splitter

---

## 4. Tech Stack

### Primary Stack

| Layer | Technology | Reason |
|---|---|---|
| Frontend | React + Vite | Beginner-friendly, fast, component-based |
| Styling | Tailwind CSS | Rapid UI development, mobile-first |
| Database + Realtime | Supabase | Free tier, no credit card required, has realtime sync |
| Hosting | Vercel | Free, no credit card, seamless React deployment |
| QR Code | qrcode.js | Lightweight, no dependencies |
| Session Memory | LocalStorage | Remembers session so user doesn't re-enter PIN every visit |

### Alternative Stack Options

| Layer | Primary Choice | Alternative A | Alternative B |
|---|---|---|---|
| Frontend | React + Vite | Next.js + TypeScript *(better scalability, good future upgrade)* | Flutter *(if mobile app is a future goal)* |
| Styling | Tailwind CSS | Plain CSS | Bootstrap |
| Database + Realtime | Supabase | Firebase Realtime DB *(may require CC eventually)* | Appwrite Cloud *(no CC, slightly less mature)* |
| Hosting | Vercel | Netlify *(also free, no CC)* | GitHub Pages *(more manual setup)* |
| QR Code | qrcode.js | react-qr-code | qrcode.react |

---

## 5. Core Features

### 5.1 User Identity — Username + PIN

- On first visit, user is prompted to **choose a username**
- If the username **does not exist** in Supabase → user sets a **4-digit PIN** → account is created → redirected to Dashboard
- If the username **already exists** → user enters their **PIN** → verified → redirected to Dashboard
- Wrong PIN → show error message, allow retry
- A **session token** is saved to LocalStorage so the user stays logged in without re-entering credentials every visit
- If LocalStorage is cleared → user simply enters username + PIN again → full data is retrieved from Supabase (no data lost)

#### Authentication Flow

```
Visit site
    ↓
LocalStorage has session? → Yes → Dashboard
    ↓ No
Enter username
    ↓
Username exists in Supabase?
    ↓ No                        ↓ Yes
Set a 4-digit PIN          Enter your PIN
Create account             Verify PIN
    ↓                          ↓
         Dashboard 🎉
```

### 5.2 Dashboard

- Displays a personalized greeting (e.g. *"Hey, Paco! 👋"*)
- Shows all groups the user belongs to with quick info (member count, bill count)
- Buttons to **Create a Group** or **Join via Code**

### 5.3 Group Management

- User can create a group with a **Group Name** and optional **4-digit Group PIN**
- A unique **Group ID** is auto-generated and stored in Supabase
- The **group creator is automatically assigned as the Group Owner**
- Group Owner exclusive permissions:
  - **Remove members** from the group
  - Delete the group entirely
- Group creator can share access via:
  - Shareable **link**
  - Auto-generated **QR code**
- Anyone with the link/QR can join the group (Group PIN required if set)
- Joined groups are tied to the user's Supabase account — accessible from any device

### 5.4 Bill Management

- Any group member can **add a bill** under a group
- Each bill includes:
  - Bill title / notes (e.g. *"Dinner at Jollibee, May 9"*)
  - Date
  - **Who paid the bill** (the member who shouldered the initial payment)
  - List of **itemized items** (item name + price in PHP ₱)
  - Assignment of items to specific group members
- Two splitting modes:
  - **Equal split** — total is divided equally among selected members
  - **Per-item assignment** — each item is tagged to one or more members
- Bills are visible to **all members of the group** in real time
- The **payer** is clearly displayed on each bill (e.g. *"Paid by Paco"*)

### 5.5 Settlement Tracking

- Each member's share on a bill can be marked as **Settled ✅** or **Unsettled**
- Settlement status is visible to all group members
- Useful for confirming who has already paid back the payer

### 5.6 Summary View

- Per-group summary showing:
  - Total expenses for the group
  - Each member's total share
  - Who paid which bills
  - Who has settled and who hasn't
  - Net breakdown: *"Paco owes Juan ₱250"*

---

## 6. User Flow

### New User
```
Visit site → Enter username → Set PIN → Dashboard → Create or Join Group → Add Bills → View Summary
```

### Returning User (active session)
```
Visit site → Dashboard (auto, session remembered) → Select Group → Add Bills or View Summary
```

### Returning User (session cleared)
```
Visit site → Enter username → Enter PIN → Dashboard → All data intact ✅
```

### Friend Joining via Link/QR
```
Open link/QR → Enter username (+ PIN if new) → Joined into group → Group appears on Dashboard
```

### Group Owner Managing Members
```
Open Group → Members List → Select member → Remove from group
```

---

## 7. Data Architecture

### LocalStorage (session only)

```json
{
  "sessionToken": "usr_a9f3k",
  "username": "paco"
}
```

> LocalStorage now only holds the session. All real data lives in Supabase. Clearing browser data only logs the user out — no data is lost.

### Supabase Tables

**users**
```
id            → auto ID (used as foreign key across tables)
username      → unique, indexed
pin           → hashed (never stored as plain text)
created_at    → timestamp
```

**groups**
```
id            → unique group ID (e.g. grp_x7k2m)
name          → group name
pin           → hashed Group PIN (nullable, optional)
owner_id      → references users.id
created_at    → timestamp
```

**group_members**
```
id            → auto ID
group_id      → references groups.id
user_id       → references users.id
joined_at     → timestamp
```

**bills**
```
id            → unique bill ID
group_id      → references groups.id
title         → bill name
notes         → optional description
paid_by       → references users.id (member who paid)
created_by    → references users.id (member who added the entry)
created_at    → timestamp
```

**bill_items**
```
id            → auto ID
bill_id       → references bills.id
name          → item name
price         → amount in PHP
assigned_to   → array of user IDs
```

**settlements**
```
id            → auto ID
bill_id       → references bills.id
user_id       → references users.id
is_settled    → boolean
settled_at    → timestamp (nullable)
```

---

## 8. Pages & Screens

| Page | Description |
|---|---|
| **Login / Register** | Username entry → new user sets PIN, returning user verifies PIN |
| **Dashboard** | Overview of all joined groups |
| **Create Group** | Form to create a new group with optional Group PIN |
| **Join Group** | Enter group code or auto-joined via link/QR |
| **Group Page** | List of all bills under the group + members list |
| **Add Bill** | Form to add itemized bill, assign payer, assign items to members |
| **Bill Detail** | Full breakdown of a bill including who paid and each member's share |
| **Summary Page** | Full settlement summary per group |

---

## 9. Development Phases

### Phase 1 — Foundation *(Week 1–2)*
- [ ] Project setup (React + Vite + Tailwind + Supabase)
- [ ] Username + PIN authentication flow
- [ ] Session management via LocalStorage
- [ ] Dashboard UI

### Phase 2 — Group Features *(Week 3)*
- [ ] Create & join group functionality
- [ ] Group owner role setup
- [ ] Remove member (Group Owner only)
- [ ] Shareable group link generation

### Phase 3 — Core Bill Features *(Week 4–5)*
- [ ] Add bill with itemized input
- [ ] Payer field per bill
- [ ] Per-item member assignment
- [ ] Equal split mode
- [ ] Bill list view per group

### Phase 4 — Settlement & Summary *(Week 6)*
- [ ] Mark as settled feature
- [ ] Summary view per group
- [ ] Net balance calculations (who owes who, factoring in payer)

### Phase 5 — Sharing & QR *(Week 7)*
- [ ] QR code generation
- [ ] Group PIN protection
- [ ] Real-time sync testing across devices

### Phase 6 — Polish & Edge Cases *(Week 8)*
- [ ] Mobile responsiveness polish
- [ ] Empty states and loading states
- [ ] Error handling (wrong PIN, invalid group code, kicked member, etc.)

### Phase 7 — Testing & Deployment *(Week 9)*
- [ ] Cross-browser testing
- [ ] Supabase Row Level Security (RLS) rules setup
- [ ] Deploy to Vercel
- [ ] Final QA

---

## 10. Known Limitations

| Limitation | Impact | Notes |
|---|---|---|
| No email recovery | Medium | If user forgets their PIN, no recovery option in v1 |
| Username-only identity | Low | No email verification; usernames must be chosen carefully |
| No auth on group access | Low | Anyone with the link can join; Group PIN mitigates this |
| No offline support | Low | Requires internet for Supabase sync |
| PHP currency only | Low | Intentional for v1; can expand later |
| PIN security is basic | Low | Acceptable for casual use among trusted friends |

---

## 11. Future Considerations *(Post-MVP)*

- PIN recovery via email (optional email registration)
- Multi-currency support
- Push notifications for new bills or settlements
- Export summary to image or PDF
- Dark mode
- Activity log per group (who added what, when)
- Group expiry / auto-cleanup of inactive sessions
- Migrate to Next.js + TypeScript for better scalability and maintainability
- Flutter version for Android/iOS if mobile app becomes a goal

## NOTE

- You're a Senior Fullstack Developer, apply those principles, write clean, efficient, and maintainable code.
- Project structure should be organized and follow best practices for React + Vite projects.
