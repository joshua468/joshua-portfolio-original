import type { Metadata } from "next"
import Script from "next/script"
import { Stack_Sans_Headline, Stack_Sans_Text, Fragment_Mono } from "next/font/google"
import PageTransition from "@/components/PageTransition"
import Cursor from "@/components/Cursor"
import "./globals.css"

const headline = Stack_Sans_Headline({
  subsets: ["latin"],
  weight: ["200", "300", "400"],
  variable: "--font-display",
  display: "swap",
})

const text = Stack_Sans_Text({
  subsets: ["latin"],
  weight: ["300", "400", "500", "600"],
  variable: "--font-body",
  display: "swap",
})

const mono = Fragment_Mono({
  subsets: ["latin"],
  weight: "400",
  variable: "--font-mono",
  display: "swap",
})

export const metadata: Metadata = {
  metadataBase: new URL("https://adegbesan-joshua-portfolio.vercel.app"),
  title: "Joshua Temitope — AI Product Designer",
  description:
    "AI Product Designer and Builder based in Lagos, Nigeria. I design AI-powered products, define product logic, and build real applications.",
  openGraph: {
    title: "Joshua Temitope — AI Product Designer",
    description: "I design AI-powered products, define product logic, and build real applications.",
    url: "/",
    siteName: "Joshua Temitope",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Joshua Temitope — AI Product Designer",
    description: "I design AI-powered products, define product logic, and build real applications.",
  },
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-theme="dark" suppressHydrationWarning className={`${headline.variable} ${text.variable} ${mono.variable}`}>
      <head>
        <Script id="theme-init" strategy="beforeInteractive" dangerouslySetInnerHTML={{ __html: `try{var t=localStorage.getItem('theme');if(t==='light'||t==='dark'){document.documentElement.dataset.theme=t}}catch(e){}` }} />
      </head>
      <body><Cursor /><PageTransition>{children}</PageTransition></body>
    </html>
  )
}
