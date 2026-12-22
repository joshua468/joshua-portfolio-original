"use client"

import { motion } from "framer-motion"
import Link from "next/link"
import Image from "next/image"
import Navigation from "@/components/Navigation"
import ScrollReveal from "@/components/ScrollReveal"
import HeroReveal from "@/components/HeroReveal"
import HeroLiquidField from "@/components/HeroLiquidField"
import Mascot from "@/components/Mascot"
import DesignSlideshow from "@/components/DesignSlideshow"
import SiteFooter from "@/components/SiteFooter"
import { projects, products, capabilities, experience, personal } from "@/lib/data"

const ease: [number, number, number, number] = [0.22, 1, 0.36, 1]

function ProductIcon({ slug }: { slug: string }) {
  const s = { width: 18, height: 18, viewBox: "0 0 24 24" as const, fill: "none", stroke: "currentColor", strokeWidth: 1.5, strokeLinecap: "round" as const, strokeLinejoin: "round" as const }
  switch (slug) {
    case "crampai":
      return <svg {...s}><path d="M19.5 12.572l-7.5 7.428-7.5-7.428A5 5 0 1 1 12 5.001a5 5 0 1 1 7.5 7.571" /></svg>
    case "grade":
      return <svg {...s}><rect x="3" y="3" width="18" height="18" rx="2" /><path d="M3 9h18" /><path d="M9 3v6" /><path d="M15 3v6" /><path d="M9 15h2" /><path d="M15 15h2" /><path d="M9 19h6" /></svg>
    case "calorie":
      return <svg {...s}><path d="M12 22c4-4 8-8.5 8-14C14 8 12 10 12 10S10 8 4 8c0 5.5 4 10 8 14z" /><path d="M12 22V12" /></svg>
    case "bird":
      return <svg {...s}><polygon points="8,5 19,12 8,19" /></svg>
    default:
      return <svg {...s}><circle cx="12" cy="12" r="3" /></svg>
  }
}

const featured = projects.filter((p) => p.featured)
const serviceGroups = ["Design", "Strategy", "Build", "AI"].map((category) => ({
  category,
  names: capabilities.filter((c) => c.category === category).map((c) => c.name),
}))

const stats = [
  { value: "2+", label: "Years Experience" },
  { value: "1", label: "Products Shipped" },
  { value: "2", label: "Startups Helped" },
  { value: "4", label: "Products Live" },
  { value: "5+", label: "Case Studies" },
]

export default function Home() {
  return (
    <>
      <Navigation />

      <section className="hero">
        <HeroLiquidField />
        <div className="shell hero-inner">
          <motion.div
            className="status hero-sub"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, ease }}
          >
            <span className="status-dot" />
            Open to opportunities and collaborations
          </motion.div>

          <div className="hero-copy">
            <HeroReveal
              words="Joshua Temitope"
              subElements={
                <>
                  <p className="hero-sub lead">I’m a Product Designer and Builder based in Lagos, Nigeria, creating intelligent digital products, websites and applications that turn ideas into meaningful experiences.</p>
                  <div className="hero-sub hero-actions">
                    <Link href="#featured-projects" className="btn" data-label="View Work →">View Work &rarr;</Link>
                    <Link href="/contact" className="btn btn-outline" data-label="Let's Talk">Let&apos;s Talk</Link>
                  </div>
                </>
              }
            />
          </div>
        </div>
      </section>

      <div className="shell"><hr className="rule" /></div>

      <section id="featured-projects" className="section-sm">
        <div className="shell">
          <ScrollReveal>
            <div className="stack-sm mb-md">
              <p className="eyebrow">Portfolio</p>
              <h2 className="display display-md">Featured Projects</h2>
              <p className="body-copy">A selection of products, platforms, and experiences designed to solve real-world problems.</p>
            </div>
          </ScrollReveal>

          <div className="work-list">
            {featured.map((project, i) => (
              <ScrollReveal key={project.slug} className="work-item">
                <Link href={`/details/${project.slug}`} className="work-card">
                  <div className="work-media">
                    <Image
                      src={project.slug === "skana" ? "/Skana (2).png" : project.image}
                      alt={project.title}
                      fill
                      sizes="(max-width: 809px) 100vw, 960px"
                    />
                  </div>
                  <div className="work-info">
                    <div className="work-info-top">
                      <div className="work-meta">
                        <span className="work-num">{String(i + 1).padStart(2, "0")} / {String(featured.length).padStart(2, "0")}</span>
                        <span className="eyebrow">{project.year} &middot; {project.tag}</span>
                      </div>
                      <div className="stack-sm">
                        <h3 className="display display-sm">{project.title}</h3>
                        <p className="body-copy">{project.description}</p>
                      </div>
                    </div>
                    <div className="work-foot">
                      <div className="tags">
                        {project.tags.map((t) => <span key={t} className="tag">{t}</span>)}
                      </div>
                      <span className="text-link">See Project <span className="arrow">&rarr;</span></span>
                    </div>
                  </div>
                </Link>
              </ScrollReveal>
            ))}
          </div>

          <ScrollReveal>
            <div className="mt-md">
              <a href={personal.behance} target="_blank" rel="noopener noreferrer" className="btn btn-outline" data-label="View All Projects →">
                View All Projects &rarr;
              </a>
            </div>
          </ScrollReveal>
        </div>
      </section>

      <div className="shell"><hr className="rule" /></div>

      <section className="section-sm" style={{ background: "var(--panel-soft)" }}>
        <div className="shell">
          <ScrollReveal>
            <div className="stack-sm center" style={{ alignItems: "center" }}>
              <p className="eyebrow">Gallery</p>
              <h2 className="display display-md">Some UI</h2>
              <p className="body-copy">A selection of UI and product design explorations.</p>
            </div>
          </ScrollReveal>
          <div className="mt-md"><DesignSlideshow /></div>
        </div>
      </section>

      <div className="shell"><hr className="rule" /></div>

      <section className="section-sm">
        <div className="shell">
          <ScrollReveal>
            <div className="stack-sm mb-md">
              <p className="eyebrow">Products</p>
              <h2 className="display display-md">Things I&apos;ve Built</h2>
              <p className="body-copy">Building products beyond the design file and bringing ideas to life.</p>
            </div>
          </ScrollReveal>

          <div className="product-grid">
            {products.slice(0, 4).map((p) => (
              <ScrollReveal key={p.slug} stagger>
                <a href={p.url} target="_blank" rel="noopener noreferrer" className="product-card">
                  <div className="product-card-head">
                    <div className="product-icon"><ProductIcon slug={p.slug} /></div>
                    <span className="product-card-arrow">&#8599;</span>
                  </div>
                  <div className="stack-xs">
                    <h3 className="display display-sm">{p.name}</h3>
                    <p className="body-sm">{p.overview}</p>
                  </div>
                  <div className="tags">
                    {p.tags.map((t) => <span key={t} className="tag">{t}</span>)}
                  </div>
                </a>
              </ScrollReveal>
            ))}
          </div>

          <ScrollReveal>
            <div className="mt-md">
              <Link href="/products" className="btn btn-outline" data-label="See More →">See More &rarr;</Link>
            </div>
          </ScrollReveal>
        </div>
      </section>

      <div className="shell"><hr className="rule" /></div>

      <section className="section-sm">
        <div className="shell">
          <ScrollReveal>
            <div className="stack-sm mb-md">
              <p className="eyebrow">About</p>
              <h2 className="display display-md">Designing Beyond the Interface.</h2>
            </div>
          </ScrollReveal>

          <ScrollReveal>
            <div className="stats-grid">
              {stats.map((stat) => (
                <div key={stat.label} className="stat">
                  <p className="stat-value">{stat.value}</p>
                  <p className="stat-label">{stat.label}</p>
                </div>
              ))}
            </div>
          </ScrollReveal>

          <div className="about-grid mt-lg">
            <ScrollReveal>
              <div className="stack-md">
                <p className="body-copy">I work at the intersection of product design, technology, and innovation.</p>
                <p className="body-copy">My work goes beyond creating screens. I help define product direction, uncover user needs, and design experiences that move ideas from concept to reality.</p>
              </div>
            </ScrollReveal>
            <ScrollReveal>
              <div className="stack-md">
                <p className="body-copy">With a foundation in design and growing expertise in development, I bridge the gap between strategy, user experience, and execution.</p>
                <p className="body-copy">Based in {personal.location}, I&apos;m continuously expanding my AI capabilities to build products that create meaningful impact.</p>
                <div>
                  <Link href="/about" className="text-link">More About Me <span className="arrow">&rarr;</span></Link>
                </div>
              </div>
            </ScrollReveal>
          </div>
        </div>
      </section>

      <div className="shell"><hr className="rule" /></div>

      <section className="section-sm">
        <div className="shell">
          <ScrollReveal>
            <div className="stack-sm mb-md">
              <p className="eyebrow">Capabilities</p>
              <h2 className="display display-md">What I Work With</h2>
            </div>
          </ScrollReveal>

          <div className="services">
            {serviceGroups.map((group) => (
              <ScrollReveal key={group.category} stagger>
                <div className="service-row">
                  <div className="service-title">
                    <span className="diamond" aria-hidden="true" />
                    <span>{group.category}</span>
                  </div>
                  <div className="tags">
                    {group.names.map((name) => <span key={name} className="tag">{name}</span>)}
                  </div>
                </div>
              </ScrollReveal>
            ))}
          </div>
        </div>
      </section>

      <div className="shell"><hr className="rule" /></div>

      <section id="experience" className="section-sm">
        <div className="shell shell-narrow">
          <ScrollReveal>
            <div className="stack-sm mb-md">
              <p className="eyebrow">Experience</p>
              <h2 className="display display-md">Where I&apos;ve Worked</h2>
            </div>
          </ScrollReveal>

          <div className="experience-list">
            {experience.map((exp, i) => (
              <ScrollReveal key={i} stagger>
                <div className="experience-item">
                  <p className="experience-date">{exp.date}</p>
                  <div>
                    <h3 className="display display-sm">{exp.company}</h3>
                    <p className="experience-role">{exp.role}</p>
                    <ul className="experience-points">
                      {exp.points.map((pt, j) => <li key={j}>{pt}</li>)}
                    </ul>
                  </div>
                </div>
              </ScrollReveal>
            ))}
          </div>
        </div>
      </section>

      <div className="shell"><hr className="rule" /></div>

      <section className="section cta-block">
        <div className="shell" style={{ position: "relative", zIndex: 2 }}>
          <ScrollReveal>
            <div className="stack-md" style={{ alignItems: "center" }}>
              <p className="eyebrow">Contact</p>
              <h2 className="display display-lg">Have an idea worth building?</h2>
              <p className="body-copy">Whether you&apos;re launching an AI product, building a startup, or improving an existing platform, I&apos;d love to help shape the next version of it.</p>
              <div className="row-wrap" style={{ justifyContent: "center" }}>
                <a href={`mailto:${personal.email}`} className="btn" data-label="Email Me →">Email Me &rarr;</a>
                <a href={personal.linkedin} target="_blank" rel="noopener noreferrer" className="btn btn-outline" data-label="LinkedIn">LinkedIn</a>
                <a href={personal.behance} target="_blank" rel="noopener noreferrer" className="btn btn-outline" data-label="Behance">Behance</a>
              </div>
            </div>
          </ScrollReveal>
        </div>

        <Mascot />

      </section>

      <SiteFooter />
    </>
  )
}
