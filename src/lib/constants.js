/**
 * Group icon options — used in CreateGroupModal and displayed on group cards.
 * Each entry maps a Material Symbol icon to a label and brand color.
 */
export const GROUP_ICONS = [
  { icon: 'home',                label: 'Home',        color: '#ff5f00' },
  { icon: 'flight',              label: 'Travel',      color: '#3b82f6' },
  { icon: 'restaurant',          label: 'Food',        color: '#f59e0b' },
  { icon: 'sports_esports',      label: 'Gaming',      color: '#8b5cf6' },
  { icon: 'local_bar',           label: 'Drinks',      color: '#ec4899' },
  { icon: 'favorite',            label: 'Personal',    color: '#ef4444' },
  { icon: 'shopping_bag',        label: 'Shopping',    color: '#10b981' },
  { icon: 'confirmation_number', label: 'Events',      color: '#f97316' },
  { icon: 'directions_car',      label: 'Transport',   color: '#6b7280' },
  { icon: 'work',                label: 'Work',        color: '#1d4ed8' },
]

/** Get the color for a given icon string */
export function getIconColor(iconName) {
  return GROUP_ICONS.find((i) => i.icon === iconName)?.color ?? '#ff5f00'
}

/** Format a PHP peso amount */
export function formatPHP(amount = 0) {
  return `₱${Number(amount).toLocaleString('en-PH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`
}

/** Truncate a string to maxLength */
export function truncate(str, maxLength = 24) {
  if (!str) return ''
  return str.length > maxLength ? str.slice(0, maxLength) + '…' : str
}

/** Get initials from a username */
export function getInitials(username = '') {
  return username.charAt(0).toUpperCase()
}

/** Generate the shareable group invite URL */
export function getInviteUrl(groupCode) {
  return `${window.location.origin}/join/${groupCode}`
}
