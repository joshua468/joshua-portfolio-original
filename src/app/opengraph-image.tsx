import { ImageResponse } from "next/og"

export const alt = "Joshua Temitope — AI Product Designer"
export const size = { width: 1200, height: 630 }
export const contentType = "image/png"

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "72px 84px",
          background:
            "radial-gradient(circle at 82% 24%, #1a2124 0%, #0a0c0d 42%, #000000 100%)",
          color: "#c9d0d2",
          fontFamily: "sans-serif",
          position: "relative",
        }}
      >
        <div
          style={{
            position: "absolute",
            inset: "28px",
            border: "1px solid rgba(200, 207, 209, 0.14)",
            borderRadius: "8px",
            display: "flex",
          }}
        />

        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            width: "100%",
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "12px",
              fontSize: "18px",
              letterSpacing: "0.22em",
              textTransform: "uppercase",
              color: "#8d9496",
            }}
          >
            <div
              style={{
                width: "9px",
                height: "9px",
                borderRadius: "9999px",
                background: "#c9d0d2",
                display: "flex",
              }}
            />
            PORTFOLIO
          </div>
          <div
            style={{
              fontSize: "18px",
              letterSpacing: "0.18em",
              textTransform: "uppercase",
              color: "#687679",
              display: "flex",
            }}
          >
            LAGOS, NIGERIA
          </div>
        </div>

        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "24px",
            maxWidth: "960px",
          }}
        >
          <div
            style={{
              fontSize: "88px",
              fontWeight: 300,
              lineHeight: 1.02,
              letterSpacing: "-0.025em",
              color: "#ffffff",
              display: "flex",
            }}
          >
            Joshua Temitope
          </div>
          <div
            style={{
              fontSize: "30px",
              fontWeight: 300,
              lineHeight: 1.35,
              color: "#8d9496",
              display: "flex",
            }}
          >
            AI Product Designer · Builder · Product Strategist
          </div>
        </div>

        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            width: "100%",
            paddingTop: "28px",
            borderTop: "1px solid rgba(200, 207, 209, 0.2)",
          }}
        >
          <div
            style={{
              fontSize: "19px",
              color: "#c9d0d2",
              letterSpacing: "0.02em",
              display: "flex",
            }}
          >
            AI-powered products · Product logic · Real applications
          </div>
          <div
            style={{
              fontSize: "17px",
              color: "#687679",
              letterSpacing: "0.04em",
              display: "flex",
              flexShrink: 0,
            }}
          >
            adegbesan-joshua-portfolio.vercel.app
          </div>
        </div>
      </div>
    ),
    { ...size }
  )
}
