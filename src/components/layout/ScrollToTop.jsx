import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'

/**
 * ScrollToTop component scrolls the window to the top
 * whenever the location (pathname) changes, ensuring a seamless page transition.
 */
export default function ScrollToTop() {
  const { pathname } = useLocation()

  useEffect(() => {
    window.scrollTo({
      top: 0,
      left: 0,
      behavior: 'instant', // instant scroll to avoid weird visual lag on component swap
    })
  }, [pathname])

  return null
}
