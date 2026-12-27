"use client"

import { useState } from "react"
import { motion } from "framer-motion"
import Navigation from "@/components/Navigation"
import SiteFooter from "@/components/SiteFooter"
import { personal } from "@/lib/data"

const ease: [number, number, number, number] = [0.22, 1, 0.36, 1]

const fields = [
  { key: "name", label: "Name", type: "text", placeholder: "Your name", idx: "01" },
  { key: "email", label: "Email", type: "email", placeholder: "you@example.com", idx: "02" },
  { key: "message", label: "Message", type: "textarea", placeholder: "Tell me about your project, timeline, and what you're looking for...", idx: "03" },
] as const

export default function Contact() {
  const [form, setForm] = useState({ name: "", email: "", message: "" })
  const [submitted, setSubmitted] = useState(false)
  const [sending, setSending] = useState(false)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setSending(true)
    try {
      const res = await fetch("https://api.web3forms.com/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          access_key: "ff765f3a-5769-49f2-838f-24d4461f706a",
          name: form.name,
          email: form.email,
          message: form.message,
          subject: `New message from ${form.name}`,
          from_name: "Joshua Temitope Portfolio",
        }),
      })
      if (res.ok) setSubmitted(true)
    } catch {
      setSubmitted(true)
    }
    setSending(false)
  }

  return (
    <>
      <Navigation />

      <section className="page-top section-sm">
        <div className="shell">
          <motion.div
            className="status"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, ease }}
          >
            <span className="status-dot" />
            Open to opportunities
          </motion.div>

          <motion.div
            className="stack-sm mt-md"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, ease, delay: 0.05 }}
          >
            <h1 className="display display-lg">Have an idea worth building?</h1>
            <p className="body-copy">Tell me what you&apos;re building. I read every message myself and usually reply within a day.</p>
          </motion.div>

          <hr className="rule mt-lg mb-lg" />

          <div className="contact-grid">
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.7, ease, delay: 0.1 }}
            >
              <div className="stack-sm mb-md">
                <h2 className="display display-md">Let&apos;s talk</h2>
                <p className="body-copy">Fill out the form and I&apos;ll get back to you as soon as possible.</p>
              </div>

              {submitted ? (
                <motion.div
                  className="success-box"
                  initial={{ opacity: 0, scale: 0.97 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ duration: 0.4, ease }}
                >
                  <span className="success-dot" />
                  <p className="body-copy body-light">Message sent — I&apos;ll get back to you within 24 hours.</p>
                </motion.div>
              ) : (
                <form onSubmit={handleSubmit} className="contact-form">
                  {fields.map((f) => (
                    <div key={f.key}>
                      <label htmlFor={`cp-${f.key}`} className="field-label">
                        <span className="field-idx">{f.idx}</span>
                        {f.label}
                      </label>
                      {f.type === "textarea" ? (
                        <textarea
                          id={`cp-${f.key}`}
                          required
                          rows={5}
                          value={form[f.key]}
                          onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}
                          className="field-input"
                          placeholder={f.placeholder}
                        />
                      ) : (
                        <input
                          id={`cp-${f.key}`}
                          type={f.type}
                          required
                          value={form[f.key as "name" | "email"]}
                          onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}
                          className="field-input"
                          placeholder={f.placeholder}
                        />
                      )}
                    </div>
                  ))}
                  <div>
                    <button type="submit" className="btn" data-label={sending ? "Sending..." : "Send Message"} disabled={sending}>
                      {sending ? "Sending..." : "Send Message"}
                      {!sending && <span aria-hidden="true">&rarr;</span>}
                    </button>
                  </div>
                </form>
              )}
            </motion.div>

            <motion.div
              className="contact-aside"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.7, ease, delay: 0.2 }}
            >
              <div className="info-card info-card-dark">
                <div className="info-card-title">
                  <span className="status-dot" style={{ background: "currentColor" }} />
                  Currently available
                </div>
                <p className="info-label">Usually responds within 24 hours</p>
              </div>

              <div className="info-card">
                <p className="eyebrow mb-sm">Quick contact</p>
                <div>
                  {[
                    { icon: "mail", label: "Email", value: personal.email, href: `mailto:${personal.email}` },
                    { icon: "pin", label: "Address", value: personal.street },
                    { icon: "pin", label: "Location", value: personal.location },
                    { icon: "clock", label: "Working hours", value: "Mon – Fri, 9am – 6pm WAT" },
                  ].map((item) => (
                    <div key={item.label} className="info-row">
                      <div className="info-icon">
                        {item.icon === "mail" && (
                          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                            <rect width="20" height="16" x="2" y="4" rx="2" /><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
                          </svg>
                        )}
                        {item.icon === "pin" && (
                          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" /><circle cx="12" cy="10" r="3" />
                          </svg>
                        )}
                        {item.icon === "clock" && (
                          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                            <circle cx="12" cy="12" r="10" /><polyline points="12 6 12 12 16 14" />
                          </svg>
                        )}
                      </div>
                      <div>
                        <p className="eyebrow" style={{ fontSize: "0.6rem" }}>{item.label}</p>
                        {item.href ? (
                          <a href={item.href} className="info-value">{item.value}</a>
                        ) : (
                          <p className="info-value">{item.value}</p>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="social-pills">
                <a href={personal.linkedin} target="_blank" rel="noopener noreferrer" className="social-pill">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-2-2 2 2 0 0 0-2 2v7h-4v-7a6 6 0 0 1 6-6z" />
                    <rect width="4" height="12" x="2" y="9" /><circle cx="4" cy="4" r="2" />
                  </svg>
                  LinkedIn
                </a>
                <a href={personal.behance} target="_blank" rel="noopener noreferrer" className="social-pill">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M3 18V6h4.5a3.5 3.5 0 0 1 0 7H3" />
                    <path d="M3 12h5.5a3.5 3.5 0 0 1 0 7H3" />
                    <path d="M14 16.5a3.5 3.5 0 1 0 7 0 3.5 3.5 0 1 0-7 0" />
                    <path d="M14 10h7" />
                  </svg>
                  Behance
                </a>
              </div>
            </motion.div>
          </div>
        </div>
      </section>

      <SiteFooter />
    </>
  )
}
