"use client"

import { motion } from "framer-motion"
import { fadeUp } from "@/lib/animations"

export default function SectionHeader({
  eyebrow,
  title,
  description,
}: {
  eyebrow: string
  title: string
  description?: string
}) {
  return (
    <motion.div
      className="page-head"
      variants={fadeUp}
      initial="hidden"
      whileInView="visible"
      viewport={{ once: true, margin: "-60px" }}
    >
      <span className="eyebrow">{eyebrow}</span>
      <h1 className="display display-lg">{title}</h1>
      {description && <p className="body-copy">{description}</p>}
    </motion.div>
  )
}
