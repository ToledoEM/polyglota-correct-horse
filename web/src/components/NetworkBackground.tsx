import { useEffect, useRef } from 'react'
import { buildNetwork, moveNetwork, resizeNetwork } from '../lib/network'

/** Right edge of the text column (.content in style.css). The network is fainter behind it. */
const COLUMN = 1100

/** Decoration only: hidden from screen readers and never takes a click. */
export function NetworkBackground() {
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = ref.current!
    const context = canvas.getContext('2d')
    if (!context) return
    const root = document.documentElement
    const still = window.matchMedia('(prefers-reduced-motion: reduce)')
    const box = canvas.getBoundingClientRect()
    let network = buildNetwork(box.width, box.height)
    let colour = { accent: '', muted: '' }
    let pointer: { x: number; y: number } | null = null
    let frame = 0
    let last = 0

    const draw = () => {
      const { width, height, nodes, links } = network
      const strength = (x: number) => 0.4 + 0.6 * Math.min(Math.max((x - COLUMN) / 100, 0), 1)
      context.clearRect(0, 0, width, height)
      const setFont = (size: number) => {
        context.font = `500 ${(width < 700 ? 12 : 14) * size}px Inter, system-ui, sans-serif`
      }
      context.textAlign = 'center'
      context.textBaseline = 'middle'
      context.lineWidth = 1
      context.strokeStyle = colour.muted
      for (const [from, to] of links) {
        const word = nodes[from]
        const dot = nodes[to]
        const dx = dot.x - word.x
        const dy = dot.y - word.y
        // Start at the edge of the word, not under its letters.
        setFont(word.size)
        const half = context.measureText(word.word).width / 2 + 5
        const gap = Math.min(half / Math.max(Math.abs(dx), 0.01), (11 * word.size) / Math.max(Math.abs(dy), 0.01))
        if (gap >= 1) continue
        context.globalAlpha = 0.36 * dot.strength * strength((word.x + dot.x) / 2)
        context.beginPath()
        context.moveTo(word.x + dx * gap, word.y + dy * gap)
        context.lineTo(dot.x, dot.y)
        context.stroke()
      }
      for (const node of nodes) {
        context.globalAlpha = 0.8 * node.strength * strength(node.x)
        context.fillStyle = node.word ? colour.muted : colour.accent
        if (node.word) {
          setFont(node.size)
          context.fillText(node.word, node.x, node.y)
        } else {
          context.beginPath()
          context.arc(node.x, node.y, node.size, 0, 2 * Math.PI)
          context.fill()
        }
      }
    }

    const step = (time: number) => {
      moveNetwork(network, last ? time - last : 0, pointer)
      last = time
      draw()
      frame = requestAnimationFrame(step)
    }
    const start = () => {
      cancelAnimationFrame(frame)
      last = 0
      if (still.matches) draw()
      else frame = requestAnimationFrame(step)
    }
    const resize = () => {
      const { width, height } = canvas.getBoundingClientRect()
      const scale = Math.min(window.devicePixelRatio || 1, 2)
      canvas.width = width * scale
      canvas.height = height * scale
      context.setTransform(scale, 0, 0, scale, 0, 0)
      network = resizeNetwork(network, width, height)
      draw()
    }
    const readColours = () => {
      const style = getComputedStyle(root)
      colour = {
        accent: style.getPropertyValue('--accent').trim(),
        muted: style.getPropertyValue('--muted').trim(),
      }
      draw()
    }
    const onMove = (event: PointerEvent) => {
      const box = canvas.getBoundingClientRect()
      pointer = { x: event.clientX - box.left, y: event.clientY - box.top }
    }
    const onLeave = () => {
      pointer = null
    }

    readColours()
    resize()
    start()
    const size = new ResizeObserver(resize)
    size.observe(canvas)
    const theme = new MutationObserver(readColours)
    theme.observe(root, { attributeFilter: ['data-theme', 'data-mode'] })
    window.addEventListener('pointermove', onMove)
    root.addEventListener('pointerleave', onLeave)
    still.addEventListener('change', start)
    // Without motion nothing else redraws the words when their font arrives.
    document.fonts.addEventListener('loadingdone', draw)
    return () => {
      cancelAnimationFrame(frame)
      size.disconnect()
      theme.disconnect()
      window.removeEventListener('pointermove', onMove)
      root.removeEventListener('pointerleave', onLeave)
      still.removeEventListener('change', start)
      document.fonts.removeEventListener('loadingdone', draw)
    }
  }, [])

  return <canvas ref={ref} className="network" aria-hidden="true" />
}
