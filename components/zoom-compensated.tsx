"use client"

import { useEffect, useState, type CSSProperties, type ReactNode } from "react"
import { useBrowserZoom } from "@/hooks/use-browser-zoom"
import { cn } from "@/lib/utils"

type ZoomCompensatedProps = {
  children: ReactNode
  className?: string
  origin?: CSSProperties["transformOrigin"]
}

const CENTER_BOOST_MEDIA = "(min-width: 1700px) and (min-height: 880px)"

export function ZoomCompensated({
  children,
  className,
  origin = "bottom left",
}: ZoomCompensatedProps) {
  const browserZoom = useBrowserZoom()
  const [centerBoost, setCenterBoost] = useState(1)

  useEffect(() => {
    const mql = window.matchMedia(CENTER_BOOST_MEDIA)
    const sync = () => setCenterBoost(mql.matches ? 1.1 : 1)
    sync()
    mql.addEventListener("change", sync)
    return () => mql.removeEventListener("change", sync)
  }, [])

  const scale = 1 / (browserZoom * centerBoost)
  const needsCompensation = Math.abs(scale - 1) > 0.01

  return (
    <div
      className={cn(className)}
      style={
        needsCompensation
          ? {
              transform: `scale(${scale})`,
              transformOrigin: origin,
            }
          : undefined
      }
    >
      {children}
    </div>
  )
}
