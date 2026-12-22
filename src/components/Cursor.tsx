"use client"

import { useEffect, useRef } from "react"

const interactiveSelector = "a, button, [role='button'], input, textarea, select, [data-cursor-interactive]"

export default function Cursor() {
  const dotRef = useRef<HTMLDivElement>(null)
  const ringRef = useRef<HTMLDivElement>(null)
  const satelliteRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const fine = window.matchMedia("(pointer: fine)")
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)")
    const body = document.body
    let active = false
    let raf = 0
    let lastTime = performance.now()
    let lastMoveTime = performance.now()
    let pointerX = 0
    let pointerY = 0
    let lastX = 0
    let lastY = 0
    let ringX = 0
    let ringY = 0
    let rawVx = 0
    let rawVy = 0
    let vx = 0
    let vy = 0
    let angle = 0
    let hover = 0
    let hoverTarget = 0
    let press = 0
    let pressTarget = 0
    let opacity = 0
    let inside = false
    let positioned = false

    const dot = dotRef.current
    const ring = ringRef.current
    const satellite = satelliteRef.current

    function frame(now: number) {
      raf = 0
      if (!active) return
      const dt = Math.min(0.032, Math.max(0.001, (now - lastTime) / 1000))
      lastTime = now

      const follow = 1 - Math.pow(0.78, dt * 60)
      ringX += (pointerX - ringX) * follow
      ringY += (pointerY - ringY) * follow

      hover += (hoverTarget - hover) * (1 - Math.pow(0.84, dt * 60))
      press += (pressTarget - press) * (1 - Math.pow(0.72, dt * 60))
      opacity += ((inside ? 1 : 0) - opacity) * (1 - Math.pow(0.86, dt * 60))

      vx += (rawVx - vx) * (1 - Math.pow(0.7, dt * 60))
      vy += (rawVy - vy) * (1 - Math.pow(0.7, dt * 60))
      rawVx *= Math.pow(0.82, dt * 60)
      rawVy *= Math.pow(0.82, dt * 60)

      const speed = Math.min(1, Math.hypot(vx, vy) / 1.6)
      angle += (0.35 + speed * 2.4 + hover * 0.6) * dt
      const radius = 17 + hover * 6
      const satelliteX = ringX + Math.cos(angle) * radius
      const satelliteY = ringY + Math.sin(angle) * radius
      const ringScale = 1 + hover * 0.22 - press * 0.08

      if (dot && ring && satellite) {
        dot.style.transform = `translate3d(${pointerX}px, ${pointerY}px, 0) translate(-50%, -50%)`
        ring.style.transform = `translate3d(${ringX}px, ${ringY}px, 0) translate(-50%, -50%) scale(${ringScale.toFixed(3)})`
        satellite.style.transform = `translate3d(${satelliteX}px, ${satelliteY}px, 0) translate(-50%, -50%)`
        dot.style.opacity = (opacity * 0.9).toFixed(3)
        ring.style.opacity = (opacity * (0.55 + hover * 0.25)).toFixed(3)
        satellite.style.opacity = (opacity * (0.7 + hover * 0.3)).toFixed(3)
      }

      raf = requestAnimationFrame(frame)
    }

    function start() {
      if (raf || !active || document.hidden) return
      lastTime = performance.now()
      raf = requestAnimationFrame(frame)
    }

    function stop() {
      if (raf) cancelAnimationFrame(raf)
      raf = 0
    }

    const onPointerMove = (event: PointerEvent) => {
      const now = performance.now()
      const delta = Math.max(8, now - lastMoveTime)
      rawVx = (event.clientX - lastX) / (delta / 1000)
      rawVy = (event.clientY - lastY) / (delta / 1000)
      pointerX = event.clientX
      pointerY = event.clientY
      lastX = event.clientX
      lastY = event.clientY
      lastMoveTime = now
      inside = true
      if (!positioned) {
        ringX = pointerX
        ringY = pointerY
        positioned = true
      }
    }

    const onPointerOver = (event: PointerEvent) => {
      const target = event.target as Element | null
      if (target?.closest(interactiveSelector)) hoverTarget = 1
    }

    const onPointerOut = (event: PointerEvent) => {
      const from = (event.target as Element | null)?.closest(interactiveSelector)
      const to = (event.relatedTarget as Element | null)?.closest(interactiveSelector)
      if (from && !to) hoverTarget = 0
    }

    const onPointerDown = () => { pressTarget = 1 }
    const onPointerUp = () => { pressTarget = 0 }
    const onLeave = () => { inside = false }
    const onEnter = () => { inside = true }
    const onVisibility = () => {
      if (document.hidden) stop()
      else start()
    }

    const sync = () => {
      const next = fine.matches && !reduced.matches
      if (next === active) return
      active = next
      if (active) {
        body.dataset.cursor = "orbit"
        start()
      } else {
        stop()
        delete body.dataset.cursor
        inside = false
        hoverTarget = 0
        pressTarget = 0
        opacity = 0
      }
    }

    window.addEventListener("pointermove", onPointerMove, { passive: true })
    document.addEventListener("pointerover", onPointerOver, { passive: true })
    document.addEventListener("pointerout", onPointerOut, { passive: true })
    window.addEventListener("pointerdown", onPointerDown, { passive: true })
    window.addEventListener("pointerup", onPointerUp, { passive: true })
    document.documentElement.addEventListener("mouseleave", onLeave)
    document.documentElement.addEventListener("mouseenter", onEnter)
    document.addEventListener("visibilitychange", onVisibility)
    fine.addEventListener("change", sync)
    reduced.addEventListener("change", sync)

    sync()

    return () => {
      stop()
      window.removeEventListener("pointermove", onPointerMove)
      document.removeEventListener("pointerover", onPointerOver)
      document.removeEventListener("pointerout", onPointerOut)
      window.removeEventListener("pointerdown", onPointerDown)
      window.removeEventListener("pointerup", onPointerUp)
      document.documentElement.removeEventListener("mouseleave", onLeave)
      document.documentElement.removeEventListener("mouseenter", onEnter)
      document.removeEventListener("visibilitychange", onVisibility)
      fine.removeEventListener("change", sync)
      reduced.removeEventListener("change", sync)
      delete body.dataset.cursor
    }
  }, [])

  return (
    <div className="cursor-orbit" aria-hidden="true">
      <div ref={dotRef} className="cursor-dot" />
      <div ref={ringRef} className="cursor-ring" />
      <div ref={satelliteRef} className="cursor-satellite" />
    </div>
  )
}
