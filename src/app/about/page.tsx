"use client"

import Link from "next/link"
import { motion } from "framer-motion"
import Image from "next/image"
import Navigation from "@/components/Navigation"
import SectionHeader from "@/components/SectionHeader"
import SiteFooter from "@/components/SiteFooter"
import ScrollReveal from "@/components/ScrollReveal"
import { personal } from "@/lib/data"

const ease: [number, number, number, number] = [0.22, 1, 0.36, 1]

function FadeUp({ children, delay = 0 }: { children: React.ReactNode; delay?: number }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-60px" }}
      transition={{ duration: 0.7, ease, delay }}
    >
      {children}
    </motion.div>
  )
}

export default function About() {
  return (
    <>
      <Navigation />

      <section className="page-top pb-large">
        <div className="shell">
          <SectionHeader eyebrow="About" title="Designing beyond the interface." />

          <div className="about-grid">
            <FadeUp>
              <div className="about-photo">
                <Image src="/Portfolio%20image.png" alt={personal.name} width={800} height={800} />
              </div>
            </FadeUp>

            <FadeUp delay={0.05}>
              <div className="stack-md">
                <p className="body-copy">I work at the intersection of product design, AI, and technology.</p>
                <p className="body-copy">My focus goes beyond screens. I help define product direction, shape user experiences, and design functional systems that translate ideas into real, usable products.</p>
                <p className="body-copy">With a foundation in design and growing technical expertise, I bridge the gap between product strategy, user needs, and execution.</p>
                <p className="body-copy">I&apos;ve designed AI-driven healthcare interfaces (HealthAI), built and shipped live products (CrampAI, Grade Calculator), created Figma plugins (FrameForge, Modal Builder), and led end-to-end product design for multi-screen applications like Cirql.</p>
                <div className="row-wrap mt-sm">
                  <a href={`mailto:${personal.email}`} className="btn" data-label="Email">Email</a>
                  <a href={personal.linkedin} target="_blank" rel="noopener noreferrer" className="btn btn-outline" data-label="LinkedIn">LinkedIn</a>
                  <a href={personal.behance} target="_blank" rel="noopener noreferrer" className="btn btn-outline" data-label="Behance">Behance</a>
                </div>
              </div>
            </FadeUp>
          </div>

          <FadeUp>
            <div className="center mt-lg">
              <p className="body-copy mb-sm">Want to see my full work history?</p>
              <Link href="/#experience" className="text-link">View Experience <span className="arrow">&rarr;</span></Link>
            </div>
          </FadeUp>

          <ScrollReveal>
            <div className="release-card mt-lg">
              <p className="eyebrow">New Release</p>
              <h2 className="display display-sm">The Complete Guide to Context Engineering</h2>
              <p className="body-copy">A practical guide to designing context systems for AI products — from prompt architecture to production workflows.</p>
              <a href="https://selar.com/038p8xz8a7" target="_blank" rel="noopener noreferrer" className="btn" data-label="Buy Now →">Buy Now &rarr;</a>
            </div>
          </ScrollReveal>
        </div>
      </section>

      <SiteFooter />
    </>
  )
}
