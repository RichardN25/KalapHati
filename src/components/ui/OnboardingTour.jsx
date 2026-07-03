import { useEffect, useState, useRef } from 'react'
import { createPortal } from 'react-dom'

export default function OnboardingTour({ steps, onComplete, onSkip }) {
  const [currentStepIndex, setCurrentStepIndex] = useState(0)
  const [coords, setCoords] = useState(null)
  const [isVisible, setIsVisible] = useState(false)
  
  const currentStep = steps[currentStepIndex]
  const tooltipRef = useRef(null)

  // Lock scrolling on mount and restore on unmount
  useEffect(() => {
    const originalBodyOverflow = document.body.style.overflow
    const originalBodyTouchAction = document.body.style.touchAction
    document.body.style.overflow = 'hidden'
    document.body.style.touchAction = 'none'

    // Also target modal body or other potential scrollable divs
    const scrollContainers = document.querySelectorAll('.lem-body, .bll-list-card, .tdm-member-list')
    const savedStates = []
    scrollContainers.forEach((el) => {
      savedStates.push({ el, overflow: el.style.overflow, touchAction: el.style.touchAction })
      el.style.overflow = 'hidden'
      el.style.touchAction = 'none'
    })

    return () => {
      document.body.style.overflow = originalBodyOverflow
      document.body.style.touchAction = originalBodyTouchAction
      savedStates.forEach(({ el, overflow, touchAction }) => {
        el.style.overflow = overflow
        el.style.touchAction = touchAction
      })
    }
  }, [])

  // Function to calculate target coordinates
  const updateCoords = () => {
    if (!currentStep) return
    
    let target = null
    if (Array.isArray(currentStep.targetSelector)) {
      for (const selector of currentStep.targetSelector) {
        const el = document.querySelector(selector)
        if (el && el.getBoundingClientRect().width > 0) {
          target = el
          break
        }
      }
    } else {
      target = document.querySelector(currentStep.targetSelector)
    }

    if (target) {
      const freshRect = target.getBoundingClientRect()
      setCoords({
        top: freshRect.top + window.scrollY,
        left: freshRect.left + window.scrollX,
        width: freshRect.width,
        height: freshRect.height,
        rawTop: freshRect.top,
        rawLeft: freshRect.left,
        rawRight: freshRect.right,
        rawBottom: freshRect.bottom
      })
      setIsVisible(true)
    } else {
      setCoords(null)
      setIsVisible(true)
    }
  }

  // Trigger smooth scrolling whenever the step changes
  useEffect(() => {
    if (!currentStep) return
    
    let target = null
    if (Array.isArray(currentStep.targetSelector)) {
      for (const selector of currentStep.targetSelector) {
        const el = document.querySelector(selector)
        if (el && el.getBoundingClientRect().width > 0) {
          target = el
          break
        }
      }
    } else {
      target = document.querySelector(currentStep.targetSelector)
    }

    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }
  }, [currentStepIndex, currentStep])

  // Coordinate tracking animation loop (60fps follow logic)
  useEffect(() => {
    let animationFrameId

    const loop = () => {
      updateCoords()
      animationFrameId = requestAnimationFrame(loop)
    }

    animationFrameId = requestAnimationFrame(loop)

    return () => {
      cancelAnimationFrame(animationFrameId)
    }
  }, [currentStepIndex, currentStep])

  if (!isVisible) return null

  const handleNext = (e) => {
    e.currentTarget.blur()
    if (currentStepIndex < steps.length - 1) {
      setCurrentStepIndex(currentStepIndex + 1)
    } else {
      onComplete()
    }
  }

  const handleBack = (e) => {
    e.currentTarget.blur()
    if (currentStepIndex > 0) {
      setCurrentStepIndex(currentStepIndex - 1)
    }
  }

  let tooltipStyle = {}
  let arrowClass = ''
  let arrowStyle = {}

  if (coords) {
    const spaceBelow = window.innerHeight - coords.rawBottom
    const spaceAbove = coords.rawTop
    
    // Ensure tooltip doesn't clip on mobile screen edges
    const isMobile = window.innerWidth < 640
    const halfWidth = isMobile ? 140 : 160
    let leftPos = coords.left + coords.width / 2
    if (leftPos - halfWidth < 12) {
      leftPos = halfWidth + 12
    }
    if (leftPos + halfWidth > window.innerWidth - 12) {
      leftPos = window.innerWidth - halfWidth - 12
    }
    const arrowOffset = (coords.left + coords.width / 2) - leftPos

    // Decide vertical placement based on available viewport space
    // On mobile viewports we use a lower threshold since tooltips are smaller and space is tight.
    const threshold = isMobile ? 130 : 220

    if (spaceBelow < threshold && spaceAbove < threshold) {
      // Fallback: place fixed at bottom or top of viewport when target takes up too much space
      const targetCenterY = coords.rawTop + coords.height / 2
      const placeAtTop = targetCenterY > window.innerHeight / 2
      
      tooltipStyle = {
        position: 'fixed',
        left: '50%',
        transform: 'translateX(-50%)',
        zIndex: 100000,
        width: isMobile ? '280px' : '320px'
      }
      
      if (placeAtTop) {
        tooltipStyle.top = 'max(24px, env(safe-area-inset-top))'
      } else {
        tooltipStyle.bottom = 'max(24px, env(safe-area-inset-bottom))'
      }
      
      arrowClass = ''
      arrowStyle = {}
    } else if (spaceBelow >= threshold || spaceBelow >= spaceAbove) {
      // Place below target
      tooltipStyle = {
        position: 'absolute',
        top: `${coords.top + coords.height + 12}px`,
        left: `${leftPos}px`,
        transform: 'translateX(-50%)',
        zIndex: 100000
      }
      arrowClass = 'kh-tour-arrow--top'
      arrowStyle = { left: `calc(50% + ${arrowOffset}px)` }
    } else {
      // Place above target
      tooltipStyle = {
        position: 'absolute',
        top: `${coords.top - 12}px`,
        left: `${leftPos}px`,
        transform: 'translate(-50%, -100%)',
        zIndex: 100000
      }
      arrowClass = 'kh-tour-arrow--bottom'
      arrowStyle = { left: `calc(50% + ${arrowOffset}px)` }
    }
  } else {
    tooltipStyle = {
      position: 'fixed',
      top: '50%',
      left: '50%',
      transform: 'translate(-50%, -50%)',
      zIndex: 100000
    }
  }

  return createPortal(
    <div className="kh-tour-overlay">
      {coords && (
        <div
          className="kh-tour-spotlight"
          style={{
            top: `${coords.top - 4}px`,
            left: `${coords.left - 4}px`,
            width: `${coords.width + 8}px`,
            height: `${coords.height + 8}px`,
          }}
        />
      )}

      <div
        ref={tooltipRef}
        className="kh-tour-tooltip animate-scale-up"
        style={tooltipStyle}
      >
        {arrowClass && <div className={`kh-tour-arrow ${arrowClass}`} style={arrowStyle} />}
        
        <div className="kh-tour-tooltip__header">
          <h4 className="kh-tour-tooltip__title">{currentStep.title}</h4>
          <span className="kh-tour-tooltip__step">
            {currentStepIndex + 1}/{steps.length}
          </span>
        </div>
        
        <p className="kh-tour-tooltip__content">{currentStep.content}</p>
        
        <div className="kh-tour-tooltip__actions">
          <button
            key={`btn-skip-${currentStepIndex}`}
            onClick={(e) => { e.currentTarget.blur(); onSkip(); }}
            className="kh-tour-btn-skip"
          >
            Skip Tour
          </button>
          
          <div className="kh-tour-tooltip__right-actions">
            {currentStepIndex > 0 && (
              <button
                key={`btn-back-${currentStepIndex}`}
                onClick={handleBack}
                className="kh-tour-btn-back"
              >
                Back
              </button>
            )}
            <button
              key={`btn-next-${currentStepIndex}`}
              onClick={handleNext}
              className="kh-tour-btn-next"
            >
              {currentStepIndex === steps.length - 1 ? 'Finish' : 'Next'}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  )
}
