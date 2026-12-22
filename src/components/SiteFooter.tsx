"use client"

import Link from "next/link"
import dynamic from "next/dynamic"
import { personal } from "@/lib/data"

const CityFooter = dynamic(() => import("./CityFooter"), { ssr: false })

export default function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="footer-inner">
        <div className="stack-xs">
          <Link href="/" className="wordmark">
            joshua<span>.</span>
          </Link>
          <p className="body-sm">&copy; 2026 {personal.name}</p>
        </div>
        <div className="footer-meta">
          <p>{personal.location}</p>
          <a href={`mailto:${personal.email}`} className="text-link">
            {personal.email}
          </a>
        </div>
      </div>
      <CityFooter />
    </footer>
  )
}
