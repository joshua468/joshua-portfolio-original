"use client"

import { motion } from "framer-motion"
import Navigation from "@/components/Navigation"
import SectionHeader from "@/components/SectionHeader"
import SiteFooter from "@/components/SiteFooter"

const ease: [number, number, number, number] = [0.22, 1, 0.36, 1]

type PluginFeature = { title: string; desc: string }
type PluginCardData = {
  slug: string
  name: string
  tagline: string
  badge: string
  description: string
  url: string
  stats: { value: string; label: string }[]
  features: PluginFeature[]
}

const pluginData: PluginCardData[] = [
  {
    slug: "modal-builder",
    name: "Modal Builder",
    tagline: "Prompt to Production Modal",
    badge: "New Release",
    description: "Turns plain-language descriptions into complete, production-ready modals styled by your design-system tokens or a custom color.",
    url: "https://www.figma.com/community/plugin/1683918906023341306/modal-builder?fuid=1072226195916375247",
    stats: [
      { value: "Instant", label: "Prompt to Modal" },
      { value: "Tokens", label: "Design System Aware" },
      { value: "Free", label: "Figma Community" },
    ],
    features: [
      { title: "Natural Language Prompts", desc: "Describe dialogs in a sentence ('Confirm destructive change', 'Login modal') and generate them instantly." },
      { title: "Token & Variable Aware", desc: "Automatically styled by your local design-system tokens, variables, or custom brand palettes." },
      { title: "Complete Dialog Patterns", desc: "Confirmations, alerts, forms, action sheets, and mobile bottom sheets with prompt-aware controls." },
    ],
  },
  {
    slug: "frameforge",
    name: "FrameForge",
    tagline: "React Export",
    badge: "Developer Tool",
    description: "Turn any Figma frame into clean, production-ready React components, and move from design to code faster with less repetitive work.",
    url: "https://www.figma.com/community/plugin/1648400984820108659/frameforge-react-export",
    stats: [
      { value: "100%", label: "Type-safe output" },
      { value: "Clean", label: "Production-ready JSX" },
      { value: "Free", label: "Figma Community" },
    ],
    features: [
      { title: "One-Click Export", desc: "Export any Figma frame into structured, clean React components in a single click." },
      { title: "Clean Code Output", desc: "Generates readable, idiomatic React and Tailwind/CSS code without bloated markup." },
      { title: "Design to Development", desc: "Bridge Figma designs directly into codebase assets with an intuitive, repeatable workflow." },
    ],
  },
]

function PluginIcon({ slug }: { slug: string }) {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      {slug === "modal-builder" ? (
        <><rect width="18" height="18" x="3" y="3" rx="2" /><path d="M3 9h18" /><path d="m9 15 2 2 4-4" /></>
      ) : (
        <path d="M13 2 3 14h7l-1 8 10-12h-7l1-8z" />
      )}
    </svg>
  )
}

function FeatureIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="m12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3L12 3Z" />
    </svg>
  )
}

export default function Plugin() {
  return (
    <>
      <Navigation />

      <section className="page-top section-sm">
        <div className="shell">
          <SectionHeader
            eyebrow="Figma Community"
            title="Figma Plugins"
            description="Workflow utilities crafted for designers and builders to automate UI generation, streamline tokens, and bridge design directly into production code."
          />

          <div className="plugin-grid">
            {pluginData.map((plugin, index) => (
              <motion.div
                key={plugin.slug}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.6, ease, delay: index * 0.1 }}
                className="plugin-card"
              >
                <span className="plugin-bar" aria-hidden="true" />

                <div className="plugin-head">
                  <div className="plugin-icon"><PluginIcon slug={plugin.slug} /></div>
                  <span className="plugin-badge">{plugin.badge}</span>
                </div>

                <div className="plugin-title-wrap">
                  <h2 className="display display-sm">{plugin.name}</h2>
                  <p className="plugin-tagline">{plugin.tagline}</p>
                </div>

                <p className="body-copy">{plugin.description}</p>

                <div className="stack-sm">
                  <p className="eyebrow">Key Capabilities</p>
                  <div className="plugin-features">
                    {plugin.features.map((f) => (
                      <div key={f.title} className="plugin-feature">
                        <span className="plugin-feature-icon"><FeatureIcon /></span>
                        <div>
                          <h3>{f.title}</h3>
                          <p>{f.desc}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="plugin-stats">
                  {plugin.stats.map((s) => (
                    <div key={s.label} className="plugin-stat">
                      <p className="plugin-stat-value">{s.value}</p>
                      <p className="plugin-stat-label">{s.label}</p>
                    </div>
                  ))}
                </div>

                <div className="plugin-actions">
                  <a href={plugin.url} target="_blank" rel="noopener noreferrer" className="btn" data-label="Install on Figma →">
                    Install on Figma &rarr;
                  </a>
                  <a href={plugin.url} target="_blank" rel="noopener noreferrer" className="btn btn-outline" data-label="Figma Community ↗">
                    Figma Community &#8599;
                  </a>
                </div>
              </motion.div>
            ))}
          </div>

          <div className="center mt-lg">
            <p className="body-sm">Built by Joshua Temitope • Available worldwide on the Figma Community</p>
          </div>
        </div>
      </section>

      <SiteFooter />
    </>
  )
}
