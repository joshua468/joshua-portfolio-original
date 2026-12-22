"use client"

import { useRef, useEffect, ReactNode } from "react"

export default function HeroReveal({
  words,
  subElements,
}: {
  words: string
  subElements: ReactNode
}) {
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    if (prefersReduced) {
      containerRef.current?.querySelectorAll(".hero-word, .hero-sub").forEach((el) => {
        el.classList.add("is-visible")
      })
      return
    }

    const wordEls = containerRef.current?.querySelectorAll(".hero-word") ?? []
    const subEls = containerRef.current?.querySelectorAll(".hero-sub") ?? []

    wordEls.forEach((el, i) => {
      setTimeout(() => el.classList.add("is-visible"), i * 60)
    })

    const lastWordDelay = wordEls.length * 60 + 150
    subEls.forEach((el) => {
      setTimeout(() => el.classList.add("is-visible"), lastWordDelay)
    })
  }, [])

  const wordList = words.split(" ")

  return (
    <div ref={containerRef}>
      <h1 className="display hero-title">
        {wordList.map((word, i) => (
          <span key={i} className="hero-word">
            {word}{i < wordList.length - 1 ? "\u00A0" : ""}
          </span>
        ))}
      </h1>
      {subElements}
    </div>
  )
}
