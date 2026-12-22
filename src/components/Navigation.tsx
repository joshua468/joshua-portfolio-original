"use client"

import { useState, useEffect, useCallback } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { motion, AnimatePresence } from "framer-motion"
import ThemeToggle from "@/components/ThemeToggle"

const links = [
  { href: "/", label: "home" },
  { href: "/products", label: "products" },
  { href: "/about", label: "about" },
  { href: "/contact", label: "contact" },
  { href: "/plugin", label: "plugin" },
]

const cvHref = "/Adegbesan_Joshua_Temitope_CV.docx"

export default function Navigation() {
  const [open, setOpen] = useState(false)
  const pathname = usePathname()

  const closeMenu = useCallback(() => {
    setOpen(false)
    document.body.classList.remove("scroll-locked")
  }, [])

  const toggleMenu = useCallback(() => {
    setOpen((prev) => {
      const next = !prev
      if (next) document.body.classList.add("scroll-locked")
      else document.body.classList.remove("scroll-locked")
      return next
    })
  }, [])

  useEffect(() => {
    return () => document.body.classList.remove("scroll-locked")
  }, [])

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || window.matchMedia("(pointer: coarse)").matches) return
    const targets = Array.from(document.querySelectorAll<HTMLElement>(".nav-link, .wordmark"))
    const onMove = (event: PointerEvent) => {
      const element = event.currentTarget as HTMLElement
      const rect = element.getBoundingClientRect()
      const x = Math.max(-3, Math.min(3, (event.clientX - (rect.left + rect.width / 2)) * 0.06))
      const y = Math.max(-3, Math.min(3, (event.clientY - (rect.top + rect.height / 2)) * 0.06))
      element.style.setProperty("--nav-mag-x", `${x.toFixed(2)}px`)
      element.style.setProperty("--nav-mag-y", `${y.toFixed(2)}px`)
    }
    const onLeave = (event: PointerEvent) => {
      const element = event.currentTarget as HTMLElement
      element.style.removeProperty("--nav-mag-x")
      element.style.removeProperty("--nav-mag-y")
    }
    targets.forEach((element) => {
      element.addEventListener("pointermove", onMove)
      element.addEventListener("pointerleave", onLeave)
    })
    return () => {
      targets.forEach((element) => {
        element.removeEventListener("pointermove", onMove)
        element.removeEventListener("pointerleave", onLeave)
        element.style.removeProperty("--nav-mag-x")
        element.style.removeProperty("--nav-mag-y")
      })
    }
  }, [])

  const isActive = (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href))

  return (
    <nav className="site-nav">
      <div className="shell nav-inner">
        <Link href="/" className="wordmark" onClick={closeMenu} aria-label="Joshua Temitope, home">
          joshua<span>.</span>
        </Link>

        <div className="nav-actions">
          <ul className="nav-links">
            {links.map((l) => (
              <li key={l.href}>
                <Link href={l.href} className="nav-link" data-active={isActive(l.href)}>
                  {l.label}
                </Link>
              </li>
            ))}
            <li>
              <a href={cvHref} target="_blank" rel="noopener noreferrer" className="nav-link">
                cv
              </a>
            </li>
          </ul>

          <ThemeToggle />

          <button className="nav-toggle" onClick={toggleMenu} aria-label="Menu" aria-expanded={open}>
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
              {open ? (
                <path d="M5 5l14 14M19 5 5 19" stroke="currentColor" strokeWidth="1.2" />
              ) : (
                <path d="M3 8h18M3 16h18" stroke="currentColor" strokeWidth="1.2" />
              )}
            </svg>
          </button>
        </div>
      </div>

      <AnimatePresence>
        {open && (
          <motion.div
            className="mobile-menu"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.3 }}
          >
            <div className="mobile-menu-head">
              <Link href="/" onClick={closeMenu} className="wordmark">
                joshua<span>.</span>
              </Link>
              <button className="mobile-menu-close" onClick={closeMenu} aria-label="Close menu">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
                  <path d="M5 5l14 14M19 5 5 19" stroke="currentColor" strokeWidth="1.4" />
                </svg>
              </button>
            </div>

            <div className="mobile-menu-links">
              {links.map((l, i) => (
                <motion.div
                  key={l.href}
                  initial={{ opacity: 0, y: 16 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.04 + i * 0.05, duration: 0.4 }}
                >
                  <Link href={l.href} onClick={closeMenu}>
                    {l.label}
                  </Link>
                </motion.div>
              ))}
              <motion.div
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.04 + links.length * 0.05, duration: 0.4 }}
              >
                <a href={cvHref} target="_blank" rel="noopener noreferrer" onClick={closeMenu}>
                  cv
                </a>
              </motion.div>
            </div>

            <div className="mobile-menu-foot">
              <p className="eyebrow">&copy; 2026 Joshua Temitope</p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </nav>
  )
}
