import { useLayoutEffect, useRef } from 'react'
import { useLocation, useNavigationType } from 'react-router-dom'

// מסך חדש נפתח תמיד מלמעלה. בלי זה הגלילה של המסך הקודם נשארת, ובטלפון נוחתים באמצע או בתחתית הדף.
// בחזרה אחורה (POP) לא נוגעים: הדפדפן משחזר את המקום שבו היו.
export default function ScrollToTop() {
  const { pathname } = useLocation()
  const navigationType = useNavigationType()
  const navigationTypeRef = useRef(navigationType)
  navigationTypeRef.current = navigationType

  useLayoutEffect(() => {
    if (navigationTypeRef.current !== 'POP') window.scrollTo(0, 0)
  }, [pathname])

  return null
}
