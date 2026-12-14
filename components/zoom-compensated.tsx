"use client"

import type { CSSProperties, ReactNode } from "react"
import { useBrowserZoomState } from "@/hooks/use-browser-zoom"
import { cn } from "@/lib/utils"

type ZoomCompensatedProps = {
  children: ReactNode
  className?: string
  origin?: CSSProperties["transformOrigin"]
}

export function ZoomCompensated({
  children,
  className,
  origin = "bottom left",
}: ZoomCompensatedProps) {
  const { zoom, rootFontScale } = useBrowserZoomState()
  const effectiveZoom = zoom * rootFontScale
  const needsCompensation = Math.abs(effectiveZoom - 1) > 0.01

  return (
    <div
      className={cn(className)}
      style={
        needsCompensation
          ? {
              transform: `scale(${1 / effectiveZoom})`,
              transformOrigin: origin,
            }
          : undefined
      }
    >
      {children}
    </div>
  )
}
