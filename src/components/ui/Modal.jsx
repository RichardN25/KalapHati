import { useEffect } from 'react'
import { createPortal } from 'react-dom'

/**
 * Reusable modal wrapper.
 * Closes on Escape key, traps focus on backdrop click.
 *
 * @param {boolean} isOpen
 * @param {function} onClose
 * @param {string} title
 * @param {ReactNode} children
 * @param {'sm'|'md'|'lg'} size
 */
export default function Modal({ isOpen, onClose, title, children, size = 'md' }) {
  useEffect(() => {
    if (!isOpen) return
    function onKey(e) {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [isOpen, onClose])

  // Prevent body scroll while modal is open
  useEffect(() => {
    document.body.style.overflow = isOpen ? 'hidden' : ''
    return () => { document.body.style.overflow = '' }
  }, [isOpen])

  if (!isOpen) return null

  const widthClass = {
    sm: 'modal-size-sm',
    md: 'modal-size-md',
    lg: 'modal-size-lg',
  }[size] ?? 'modal-size-md'

  return createPortal(
    <div className="modal-overlay" role="dialog" aria-modal="true">
      {/* Backdrop */}
      <div className="modal-backdrop" onClick={onClose} />

      {/* Panel */}
      <div className={`modal-panel ${widthClass}`}>
        {/* Header */}
        <div className="modal-header" style={{ justifyContent: title ? 'space-between' : 'flex-end' }}>
          {title && <h2 className="modal-title">{title}</h2>}
          <button
            onClick={onClose}
            className="modal-close-btn"
            aria-label="Close modal"
          >
            <span className="material-symbols-outlined text-xl">close</span>
          </button>
        </div>

        {/* Content */}
        <div className="modal-content">{children}</div>
      </div>
    </div>,
    document.body
  )
}
