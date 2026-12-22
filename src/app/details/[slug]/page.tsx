"use client"

import { useParams } from "next/navigation"
import Link from "next/link"
import Image from "next/image"
import Navigation from "@/components/Navigation"
import SiteFooter from "@/components/SiteFooter"
import { projects } from "@/lib/data"

export default function ProjectDetail() {
  const { slug } = useParams<{ slug: string }>()
  const project = projects.find((p) => p.slug === slug)

  if (!project) {
    return (
      <>
        <Navigation />
        <section className="page-top section-sm">
          <div className="shell">
            <p className="body-copy">Project not found</p>
          </div>
        </section>
        <SiteFooter />
      </>
    )
  }

  const sections = project.sections ?? [
    { num: "01", title: "Overview", content: project.overview },
    { num: "02", title: "Problem", content: project.problem },
    { num: "03", title: "Research", content: project.research },
    { num: "04", title: "Strategy", content: project.strategy },
    { num: "05", title: "Solution", content: project.solution },
    { num: "06", title: "Results", content: project.results },
    { num: "07", title: "Lessons", content: project.lessons },
  ]

  return (
    <>
      <Navigation />

      <section className="page-top section-sm">
        <div className="shell shell-narrow">
          <Link href="/" className="text-link mb-md" style={{ display: "inline-flex" }}>
            <span aria-hidden="true">&uarr;</span> Back to Home
          </Link>

          <div className="case-hero">
            <Image src={project.image} alt={project.title} fill priority sizes="(max-width: 809px) 100vw, 980px" />
            <div className="case-hero-content">
              <span className="eyebrow eyebrow-light">{project.tag}</span>
              <h1 className="display display-md">{project.title}</h1>
            </div>
          </div>

          <div className="meta-grid">
            {[
              { label: "Role", value: project.role },
              { label: "Year", value: project.year },
              { label: "Tools", value: project.tools },
            ].map((m) => (
              <div key={m.label}>
                <p className="meta-label">{m.label}</p>
                <p className="meta-value">{m.value}</p>
              </div>
            ))}
          </div>

          <div className="mt-lg">
            {sections.map((s) => (
              <div key={s.num} className="case-section">
                <span className="case-num">{s.num}</span>
                <div className="case-body">
                  <h2 className="display display-sm mb-sm">{s.title}</h2>
                  <p className="body-copy">{s.content}</p>
                </div>
              </div>
            ))}
          </div>

          <div className="mt-lg">
            <a href="https://www.behance.net/adegbesanjoshua" target="_blank" rel="noopener noreferrer" className="btn" data-label="View Full Project on Behance →">
              View Full Project on Behance &rarr;
            </a>
          </div>
        </div>
      </section>

      <SiteFooter />
    </>
  )
}
