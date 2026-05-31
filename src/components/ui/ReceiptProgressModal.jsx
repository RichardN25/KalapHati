import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'

/**
 * ReceiptProgressModal shows a beautiful glassmorphic overlay indicating
 * the real-time progress of canvas/receipt generation.
 *
 * @param {boolean} isOpen
 * @param {number} progress - Percentage from 0 to 100
 * @param {string} statusText - Description of the current phase
 */
export default function ReceiptProgressModal({ 
  isOpen, 
  progress, 
  statusText,
  title = 'Generating Receipt',
  successTitle = 'Receipt Ready!',
  icon = 'receipt_long',
  successIcon = 'check_circle'
}) {
  const [shouldRender, setShouldRender] = useState(isOpen)
  const [isAnimatingOut, setIsAnimatingOut] = useState(false)

  useEffect(() => {
    if (isOpen) {
      setShouldRender(true)
      setIsAnimatingOut(false)
    } else if (shouldRender) {
      setIsAnimatingOut(true)
      const timer = setTimeout(() => {
        setShouldRender(false)
        setIsAnimatingOut(false)
      }, 350) // matches index.css keyframe duration (0.35s)
      return () => clearTimeout(timer)
    }
  }, [isOpen, shouldRender])

  if (!shouldRender) return null

  const isSuccess = progress >= 100

  return createPortal(
    <div 
      className={`receipt-progress-overlay ${isAnimatingOut ? 'receipt-progress-overlay--closing' : ''}`} 
      role="dialog" 
      aria-modal="true" 
      aria-label={title}
    >
      <div className="receipt-progress-backdrop" />
      
      <div className={`receipt-progress-card ${isAnimatingOut ? 'receipt-progress-card--closing' : ''}`}>
        {/* Animated icon container */}
        <div className={`receipt-progress-icon-wrapper ${!isSuccess ? 'receipt-progress-icon--spinning' : ''}`}>
          {isSuccess ? (
            <span className="material-symbols-outlined receipt-progress-success-icon">{successIcon}</span>
          ) : (
            <span className="material-symbols-outlined receipt-progress-icon">{icon}</span>
          )}
        </div>

        {/* Title */}
        <h3 className="receipt-progress-title">
          {isSuccess ? successTitle : title}
        </h3>

        {/* Current status phase */}
        <p className="receipt-progress-status">
          {statusText || 'Preparing assets...'}
        </p>

        {/* Smooth progress bar */}
        <div className="receipt-progress-bar-container">
          <div 
            className={`receipt-progress-bar ${isSuccess ? 'receipt-progress-bar--success' : ''}`}
            style={{ width: `${progress}%` }}
          />
        </div>

        {/* Percentage text */}
        <span className={`receipt-progress-percentage ${isSuccess ? 'receipt-progress-percentage--success' : ''}`}>
          {progress}%
        </span>
      </div>
    </div>,
    document.body
  )
}

