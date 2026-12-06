import * as React from "react"

const MOBILE_BREAKPOINT = 768

export function useIsMobile(breakpoint = MOBILE_BREAKPOINT) {
  const [isMobile, setIsMobile] = React.useState<boolean>(() => {
    if (typeof window === "undefined") return false
    return window.innerWidth < breakpoint
  })

  React.useEffect(() => {
    if (typeof window === "undefined") return
    const query = `(max-width: ${breakpoint - 1}px)`
    const mql =
      typeof window.matchMedia === "function" ? window.matchMedia(query) : null
    const onChange = () => {
      setIsMobile(window.innerWidth < breakpoint)
    }

    onChange()
    if (mql?.addEventListener) {
      mql.addEventListener("change", onChange)
      return () => mql.removeEventListener("change", onChange)
    }
    window.addEventListener("resize", onChange)
    return () => window.removeEventListener("resize", onChange)
  }, [breakpoint])

  return isMobile
}
