"use client"

import Link from "next/link"
import Image from "next/image"
import Navigation from "@/components/Navigation"
import SectionHeader from "@/components/SectionHeader"
import SiteFooter from "@/components/SiteFooter"
import { projects } from "@/lib/data"

export default function Work() {
  return (
    <>
      <Navigation />

      <section className="page-top section-sm">
        <div className="shell">
          <SectionHeader
            eyebrow="Portfolio"
            title="Featured Projects"
            description="A collection of products, platforms and experiences designed to solve real problems."
          />

          <div className="index-list">
            {projects.map((project, i) => (
              <Link key={project.slug} href={`/details/${project.slug}`} className="index-card">
                <div className="index-media">
                  <Image src={project.image} alt={project.title} fill sizes="(max-width: 809px) 100vw, 800px" />
                </div>
                <div className="index-info">
                  <div className="row-between">
                    <span className="eyebrow">{project.tag}</span>
                    <span className="eyebrow">{String(i + 1).padStart(2, "0")}</span>
                  </div>
                  <div className="stack-sm">
                    <h2 className="display display-sm">{project.title}</h2>
                    <p className="body-copy">{project.description}</p>
                  </div>
                  <div className="row-between">
                    <div className="tags">
                      {project.tags.slice(0, 2).map((t) => <span key={t} className="tag">{t}</span>)}
                    </div>
                    <span className="text-link">See Project <span className="arrow">&rarr;</span></span>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <SiteFooter />
    </>
  )
}
