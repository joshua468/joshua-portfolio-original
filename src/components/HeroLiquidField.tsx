"use client"

import { useEffect, useRef } from "react"

type RenderTarget = { texture: WebGLTexture; framebuffer: WebGLFramebuffer }

const vertexSource = `#version 300 es
layout(location = 0) in vec2 aPosition;
out vec2 vUv;
void main() {
  vUv = aPosition * 0.5 + 0.5;
  gl_Position = vec4(aPosition, 0.0, 1.0);
}
`

const simulateSource = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;
uniform sampler2D uState;
uniform vec2 uTexel;
uniform vec2 uPointer;
uniform vec2 uVelocity;
uniform float uSpeed;
uniform float uActive;
uniform float uDelta;
uniform float uAspect;

void main() {
  vec4 state = texture(uState, vUv);
  float h = state.r;
  float previous = state.g;
  float left = texture(uState, vUv - vec2(uTexel.x, 0.0)).r;
  float right = texture(uState, vUv + vec2(uTexel.x, 0.0)).r;
  float down = texture(uState, vUv - vec2(0.0, uTexel.y)).r;
  float up = texture(uState, vUv + vec2(0.0, uTexel.y)).r;
  float average = (left + right + down + up) * 0.25;

  float wave = 2.0 * h - previous + 0.34 * (average - h);
  wave = mix(h, wave, 0.985);
  wave = mix(0.5, wave, 0.996);

  vec2 diff = vUv - uPointer;
  diff.x *= uAspect;
  float radius = 0.06;
  float gaussian = exp(-dot(diff, diff) / (radius * radius));
  vec2 direction = normalize(uVelocity + vec2(0.0001));
  vec2 radial = normalize(diff + vec2(0.0001));
  float push = dot(direction, radial);
  float energy = gaussian * uSpeed * uActive * (0.65 + 0.45 * push);
  wave += energy * 0.013 * min(uDelta * 60.0, 2.0);

  fragColor = vec4(clamp(wave, 0.0, 1.0), h, 0.5, 1.0);
}
`

const renderSource = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;
uniform sampler2D uState;
uniform vec2 uTexel;
uniform vec2 uLightPosition;
uniform float uLight;
uniform float uTheme;
uniform float uAspect;
uniform float uTime;

float valueNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = fract(sin(dot(i, vec2(127.1, 311.7))) * 43758.5453);
  float b = fract(sin(dot(i + vec2(1.0, 0.0), vec2(127.1, 311.7))) * 43758.5453);
  float c = fract(sin(dot(i + vec2(0.0, 1.0), vec2(127.1, 311.7))) * 43758.5453);
  float d = fract(sin(dot(i + vec2(1.0, 1.0), vec2(127.1, 311.7))) * 43758.5453);
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

void main() {
  vec2 uv = vUv;
  float left = texture(uState, uv - vec2(uTexel.x, 0.0)).r - 0.5;
  float right = texture(uState, uv + vec2(uTexel.x, 0.0)).r - 0.5;
  float down = texture(uState, uv - vec2(0.0, uTexel.y)).r - 0.5;
  float up = texture(uState, uv + vec2(0.0, uTexel.y)).r - 0.5;
  float height = (left + right + down + up) * 0.25;
  vec2 gradient = vec2(right - left, up - down);

  vec2 regionDelta = uv - vec2(0.6, 0.54);
  regionDelta.x *= uAspect;
  float region = exp(-dot(regionDelta, regionDelta) * 1.7);
  region *= smoothstep(0.02, 0.2, uv.y) * (1.0 - smoothstep(0.88, 1.0, uv.y));

  float directional = dot(gradient, normalize(vec2(-0.55, 0.84)));
  float wave = max(directional * 2.6 + height * 1.4, 0.0);
  float ripple = wave * region * 0.11;

  vec2 lightDelta = uv - uLightPosition;
  lightDelta.x *= uAspect;
  float light = exp(-dot(lightDelta, lightDelta) * 3.4) * uLight * 0.06;
  light *= smoothstep(0.0, 0.16, uv.y);

  vec2 refracted = uv + gradient * 0.42;
  float grain = abs(valueNoise(refracted * vec2(70.0, 46.0) + uTime * 0.02) - 0.5);
  grain *= smoothstep(0.004, 0.03, abs(height)) * region * 0.014;

  float amount = clamp(ripple + light + grain, 0.0, 0.13);
  vec3 color = uTheme < 0.5 ? vec3(0.86, 0.9, 0.92) : vec3(0.02, 0.03, 0.03);
  fragColor = vec4(color, amount);
}
`

export default function HeroLiquidField() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const displacementRef = useRef<SVGFEDisplacementMapElement>(null)
  const offsetRef = useRef<SVGFEOffsetElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    const hero = canvas?.closest(".hero") as HTMLElement | null
    if (!canvas || !hero) return

    const setMode = (mode: "static" | "fallback" | "webgl") => {
      hero.dataset.liquid = mode
    }

    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setMode("static")
      return
    }

    const gl = canvas.getContext("webgl2", {
      alpha: true,
      antialias: false,
      depth: false,
      stencil: false,
      premultipliedAlpha: false,
      powerPreference: "low-power",
    })

    if (!gl) {
      setMode("fallback")
      return
    }

    const compile = (type: number, source: string) => {
      const shader = gl.createShader(type)
      if (!shader) return null
      gl.shaderSource(shader, source)
      gl.compileShader(shader)
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        gl.deleteShader(shader)
        return null
      }
      return shader
    }

    const createProgram = (vertex: string, fragment: string) => {
      const vertexShader = compile(gl.VERTEX_SHADER, vertex)
      const fragmentShader = compile(gl.FRAGMENT_SHADER, fragment)
      if (!vertexShader || !fragmentShader) return null
      const program = gl.createProgram()
      if (!program) return null
      gl.attachShader(program, vertexShader)
      gl.attachShader(program, fragmentShader)
      gl.bindAttribLocation(program, 0, "aPosition")
      gl.linkProgram(program)
      gl.deleteShader(vertexShader)
      gl.deleteShader(fragmentShader)
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        gl.deleteProgram(program)
        return null
      }
      return program
    }

    const simulateProgram = createProgram(vertexSource, simulateSource)
    const renderProgram = createProgram(vertexSource, renderSource)
    if (!simulateProgram || !renderProgram) {
      setMode("fallback")
      return
    }

    const uniforms = (program: WebGLProgram, names: string[]) => {
      const map: Record<string, WebGLUniformLocation | null> = {}
      names.forEach((name) => {
        map[name] = gl.getUniformLocation(program, name)
      })
      return map
    }

    const simUniforms = uniforms(simulateProgram, [
      "uState", "uTexel", "uPointer", "uVelocity", "uSpeed", "uActive", "uDelta", "uAspect",
    ])
    const renderUniforms = uniforms(renderProgram, [
      "uState", "uTexel", "uLightPosition", "uLight", "uTheme", "uAspect", "uTime",
    ])

    const vao = gl.createVertexArray()
    const buffer = gl.createBuffer()
    if (!vao || !buffer) {
      setMode("fallback")
      return
    }
    gl.bindVertexArray(vao)
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW)
    gl.enableVertexAttribArray(0)
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)

    let targets: RenderTarget[] = []
    const destroyTargets = () => {
      targets.forEach((target) => {
        gl.deleteFramebuffer(target.framebuffer)
        gl.deleteTexture(target.texture)
      })
      targets = []
    }

    const createTargets = (width: number, height: number) => {
      destroyTargets()
      for (let index = 0; index < 2; index += 1) {
        const texture = gl.createTexture()
        const framebuffer = gl.createFramebuffer()
        if (!texture || !framebuffer) return false
        gl.bindTexture(gl.TEXTURE_2D, texture)
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
        gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer)
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0)
        if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) return false
        gl.clearColor(0.5, 0.5, 0.5, 1)
        gl.clear(gl.COLOR_BUFFER_BIT)
        targets.push({ texture, framebuffer })
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null)
      return true
    }

    const coarse = window.matchMedia("(pointer: coarse)").matches
    const touchScale = coarse ? 0.45 : 1
    const title = hero.querySelector<HTMLElement>(".hero-title")
    const words = Array.from(hero.querySelectorAll<HTMLElement>(".hero-word"))
    const magneticButtons = Array.from(hero.querySelectorAll<HTMLElement>(".hero-actions .btn"))
    const displacement = displacementRef.current
    const offset = offsetRef.current

    const pointer = {
      x: 0.5,
      y: 0.5,
      clientX: 0,
      clientY: 0,
      vx: 0,
      vy: 0,
      speed: 0,
      active: 0,
      lastX: 0.5,
      lastY: 0.5,
      lastTime: performance.now(),
    }
    let lastMove = 0
    let lightTarget = 0
    let light = 0
    let smoothX = 0.5
    let smoothY = 0.5
    let width = 1
    let height = 1
    let simWidth = 1
    let simHeight = 1
    let readIndex = 0
    let writeIndex = 1
    let raf = 0
    let visible = true
    let enabled = true
    let previousTime = performance.now()

    function stop() {
      if (raf) cancelAnimationFrame(raf)
      raf = 0
    }

    function fail() {
      enabled = false
      stop()
      setMode("fallback")
    }

    function resize() {
      const rect = hero!.getBoundingClientRect()
      const nextWidth = Math.max(1, Math.round(rect.width))
      const nextHeight = Math.max(1, Math.round(rect.height))
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5)
      const canvasWidth = Math.max(1, Math.round(nextWidth * dpr))
      const canvasHeight = Math.max(1, Math.round(nextHeight * dpr))
      if (canvas!.width !== canvasWidth || canvas!.height !== canvasHeight) {
        canvas!.width = canvasWidth
        canvas!.height = canvasHeight
      }
      const nextSimWidth = Math.max(64, Math.min(512, Math.round(canvasWidth * 0.45)))
      const nextSimHeight = Math.max(64, Math.min(512, Math.round(canvasHeight * 0.45)))
      if (nextSimWidth !== simWidth || nextSimHeight !== simHeight) {
        simWidth = nextSimWidth
        simHeight = nextSimHeight
        if (!createTargets(simWidth, simHeight)) fail()
      }
      width = nextWidth
      height = nextHeight
    }

    function updateTypography() {
      if (!title || !displacement || !offset) return
      const speedFactor = Math.min(1, pointer.speed / 1.2) * pointer.active
      let maxInfluence = 0

      words.forEach((word) => {
        const rect = word.getBoundingClientRect()
        const dx = pointer.clientX - (rect.left + rect.width / 2)
        const dy = pointer.clientY - (rect.top + rect.height / 2)
        const influence = Math.exp(-(dx * dx + dy * dy) / (180 * 180))
        maxInfluence = Math.max(maxInfluence, influence)
        const x = Math.max(-5, Math.min(5, pointer.vx * influence * 3.2))
        const y = Math.max(-5, Math.min(5, pointer.vy * influence * 3.2))
        word.style.setProperty("--liq-x", `${x.toFixed(2)}px`)
        word.style.setProperty("--liq-y", `${y.toFixed(2)}px`)
      })

      const intensity = Math.min(1, maxInfluence * speedFactor)
      if (intensity > 0.06) {
        title.style.filter = "url(#hero-liquid-text)"
        displacement.setAttribute("scale", (2.4 * intensity).toFixed(2))
        offset.setAttribute("dx", ((pointer.x - 0.5) * 18).toFixed(2))
        offset.setAttribute("dy", ((0.5 - pointer.y) * 12).toFixed(2))
      } else {
        title.style.filter = ""
        displacement.setAttribute("scale", "0")
      }
    }

    function frame(now: number) {
      raf = 0
      if (!enabled) return
      const dt = Math.min(0.033, Math.max(0.001, (now - previousTime) / 1000))
      previousTime = now

      if (now - lastMove > 48) {
        pointer.vx *= Math.pow(0.88, dt * 60)
        pointer.vy *= Math.pow(0.88, dt * 60)
        pointer.speed *= Math.pow(0.9, dt * 60)
      }
      if (!pointer.active) pointer.speed *= Math.pow(0.85, dt * 60)
      light += (lightTarget - light) * (1 - Math.pow(0.9, dt * 60))
      smoothX += (pointer.x - smoothX) * (1 - Math.pow(0.88, dt * 60))
      smoothY += (pointer.y - smoothY) * (1 - Math.pow(0.88, dt * 60))

      if (targets.length === 2) {
        gl!.bindVertexArray(vao!)
        gl!.bindFramebuffer(gl!.FRAMEBUFFER, targets[writeIndex].framebuffer)
        gl!.viewport(0, 0, simWidth, simHeight)
        gl!.useProgram(simulateProgram!)
        gl!.activeTexture(gl!.TEXTURE0)
        gl!.bindTexture(gl!.TEXTURE_2D, targets[readIndex].texture)
        gl!.uniform1i(simUniforms.uState, 0)
        gl!.uniform2f(simUniforms.uTexel, 1 / simWidth, 1 / simHeight)
        gl!.uniform2f(simUniforms.uPointer, pointer.x, pointer.y)
        gl!.uniform2f(simUniforms.uVelocity, pointer.vx, pointer.vy)
        gl!.uniform1f(simUniforms.uSpeed, pointer.speed * touchScale)
        gl!.uniform1f(simUniforms.uActive, pointer.active)
        gl!.uniform1f(simUniforms.uDelta, dt)
        gl!.uniform1f(simUniforms.uAspect, width / height)
        gl!.drawArrays(gl!.TRIANGLE_STRIP, 0, 4)

        const previousIndex = readIndex
        readIndex = writeIndex
        writeIndex = previousIndex

        gl!.bindFramebuffer(gl!.FRAMEBUFFER, null)
        gl!.viewport(0, 0, canvas!.width, canvas!.height)
        gl!.clearColor(0, 0, 0, 0)
        gl!.clear(gl!.COLOR_BUFFER_BIT)
        gl!.useProgram(renderProgram!)
        gl!.activeTexture(gl!.TEXTURE0)
        gl!.bindTexture(gl!.TEXTURE_2D, targets[readIndex].texture)
        gl!.uniform1i(renderUniforms.uState, 0)
        gl!.uniform2f(renderUniforms.uTexel, 1 / simWidth, 1 / simHeight)
        gl!.uniform2f(renderUniforms.uLightPosition, smoothX, smoothY)
        gl!.uniform1f(renderUniforms.uLight, light * touchScale)
        gl!.uniform1f(renderUniforms.uTheme, document.documentElement.dataset.theme === "light" ? 1 : 0)
        gl!.uniform1f(renderUniforms.uAspect, width / height)
        gl!.uniform1f(renderUniforms.uTime, now * 0.001)
        gl!.drawArrays(gl!.TRIANGLE_STRIP, 0, 4)
      }

      updateTypography()
      raf = requestAnimationFrame(frame)
    }

    function start() {
      if (raf || !enabled || !visible || document.hidden) return
      previousTime = performance.now()
      raf = requestAnimationFrame(frame)
    }

    const onPointerMove = (event: PointerEvent) => {
      const rect = hero!.getBoundingClientRect()
      if (!rect.width || !rect.height) return
      const x = (event.clientX - rect.left) / rect.width
      const y = 1 - (event.clientY - rect.top) / rect.height
      const now = performance.now()
      const delta = Math.max(12, now - pointer.lastTime)
      pointer.vx = (x - pointer.lastX) / (delta / 1000)
      pointer.vy = (y - pointer.lastY) / (delta / 1000)
      pointer.speed = Math.min(2.5, Math.hypot(pointer.vx, pointer.vy))
      pointer.x = x
      pointer.y = y
      pointer.clientX = event.clientX
      pointer.clientY = event.clientY
      pointer.lastX = x
      pointer.lastY = y
      pointer.lastTime = now
      pointer.active = 1
      lastMove = now
      lightTarget = 1
    }

    const onPointerLeave = () => {
      pointer.active = 0
      pointer.vx = 0
      pointer.vy = 0
      pointer.speed = 0
      lightTarget = 0
    }

    const onPointerUp = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") onPointerLeave()
    }

    const onButtonMove = (event: PointerEvent) => {
      if (coarse) return
      const element = event.currentTarget as HTMLElement
      const rect = element.getBoundingClientRect()
      const x = Math.max(-8, Math.min(8, (event.clientX - (rect.left + rect.width / 2)) * 0.12))
      const y = Math.max(-8, Math.min(8, (event.clientY - (rect.top + rect.height / 2)) * 0.12))
      element.style.setProperty("--mag-x", `${x.toFixed(2)}px`)
      element.style.setProperty("--mag-y", `${y.toFixed(2)}px`)
    }

    const onButtonLeave = (event: PointerEvent) => {
      const element = event.currentTarget as HTMLElement
      element.style.setProperty("--mag-x", "0px")
      element.style.setProperty("--mag-y", "0px")
    }

    const onVisibility = () => {
      if (document.hidden) stop()
      else if (visible) start()
    }

    const onContextLost = (event: Event) => {
      event.preventDefault()
      fail()
    }

    hero.addEventListener("pointermove", onPointerMove)
    hero.addEventListener("pointerleave", onPointerLeave)
    hero.addEventListener("pointerup", onPointerUp)
    hero.addEventListener("pointercancel", onPointerLeave)
    magneticButtons.forEach((button) => {
      button.addEventListener("pointermove", onButtonMove)
      button.addEventListener("pointerleave", onButtonLeave)
    })
    document.addEventListener("visibilitychange", onVisibility)
    canvas.addEventListener("webglcontextlost", onContextLost)

    const resizeObserver = new ResizeObserver(() => {
      resize()
      start()
    })
    resizeObserver.observe(hero)

    const intersectionObserver = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting
      if (visible) start()
      else stop()
    }, { threshold: 0.01 })
    intersectionObserver.observe(hero)

    const cleanup = () => {
      stop()
      resizeObserver.disconnect()
      intersectionObserver.disconnect()
      hero.removeEventListener("pointermove", onPointerMove)
      hero.removeEventListener("pointerleave", onPointerLeave)
      hero.removeEventListener("pointerup", onPointerUp)
      hero.removeEventListener("pointercancel", onPointerLeave)
      magneticButtons.forEach((button) => {
        button.removeEventListener("pointermove", onButtonMove)
        button.removeEventListener("pointerleave", onButtonLeave)
        button.style.removeProperty("--mag-x")
        button.style.removeProperty("--mag-y")
      })
      document.removeEventListener("visibilitychange", onVisibility)
      canvas.removeEventListener("webglcontextlost", onContextLost)
      destroyTargets()
      gl!.deleteBuffer(buffer!)
      gl!.deleteVertexArray(vao!)
      gl!.deleteProgram(simulateProgram!)
      gl!.deleteProgram(renderProgram!)
      title?.style.removeProperty("filter")
      words.forEach((word) => {
        word.style.removeProperty("--liq-x")
        word.style.removeProperty("--liq-y")
      })
      delete hero.dataset.liquid
    }

    resize()
    if (!enabled) {
      cleanup()
      return
    }
    setMode("webgl")
    start()

    return cleanup
  }, [])

  return (
    <>
      <canvas ref={canvasRef} className="hero-liquid-canvas" aria-hidden="true" />
      <div className="hero-liquid-fallback" aria-hidden="true" />
      <svg className="hero-liquid-svg" aria-hidden="true" focusable="false">
        <filter id="hero-liquid-text" x="-8%" y="-16%" width="116%" height="132%" colorInterpolationFilters="sRGB">
          <feTurbulence type="fractalNoise" baseFrequency="0.018 0.028" numOctaves="1" seed="7" result="noise" />
          <feOffset ref={offsetRef} in="noise" dx="0" dy="0" result="shifted" />
          <feDisplacementMap ref={displacementRef} in="SourceGraphic" in2="shifted" scale="0" xChannelSelector="R" yChannelSelector="G" />
        </filter>
      </svg>
    </>
  )
}
