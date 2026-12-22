/**
 * The background: "correct horse battery staple" in several languages, as a
 * bipartite network. Every line joins a word to a dot: the word's language or
 * its meaning. Places, sizes and drift are random, and new on every load.
 */
import { Rng } from './rng'

export const MEANINGS = 4

/** One language per line, words in the order of the comic. English must stay first. */
export const PHRASES = [
  ['correct', 'horse', 'battery', 'staple'],
  ['correcto', 'caballo', 'batería', 'grapa'],
  ['正しい', '馬', '電池', 'ホチキスの針'],
  ['richtig', 'Pferd', 'Batterie', 'Heftklammer'],
  ['poprawny', 'koń', 'bateria', 'zszywka'],
  ['correct', 'cheval', 'batterie', 'agrafe'],
  ['正确', '马', '电池', '订书钉'],
  ['corretto', 'cavallo', 'batteria', 'graffetta'],
  ['korrekt', 'häst', 'batteri', 'häftklammer'],
  ['correto', 'cavalo', 'bateria', 'grampo'],
  ['correct', 'paard', 'batterij', 'nietje'],
]

export interface Node {
  /** Dots have no word. */
  word: string
  /** Radius of a dot, or how much larger than normal a word is. */
  size: number
  /** 0 to 1: some nodes are fainter than others. */
  strength: number
  x: number
  y: number
  homeX: number
  homeY: number
  vx: number
  vy: number
  /** Slowly changing push that makes the node wander. */
  pushX: number
  pushY: number
}

export interface Network {
  width: number
  height: number
  nodes: Node[]
  /** Pairs of node numbers: a word, then a dot. */
  links: [number, number][]
}

interface Point {
  x: number
  y: number
}

/** Room a node keeps from the edges, so that long words are not cut. */
const MARGIN = { x: 56, y: 16 }
/** Page area for one language, in square pixels. */
const AREA = 60_000

/** This browser's own randomness. Separate from the passphrases, and never random.org. */
const rng = new Rng()
const between = (low: number, high: number) => low + ((high - low) * rng.below(2 ** 22)) / 2 ** 22
/** -1 to 1, mostly near 0. */
const bell = () => (between(-1, 1) + between(-1, 1) + between(-1, 1)) / 3

const clamp = (value: number, low: number, high: number) => Math.min(Math.max(value, low), high)

const languagesFor = (width: number, height: number) =>
  clamp(Math.floor((width * height) / AREA), 4, PHRASES.length)

/** English, then the others in random order: a small page shows different ones each time. */
function chooseLanguages(count: number): string[][] {
  const others = PHRASES.slice(1)
  const chosen = [PHRASES[0]]
  while (chosen.length < count) chosen.push(...others.splice(rng.below(others.length), 1))
  return chosen
}

export function buildNetwork(width: number, height: number): Network {
  const phrases = chooseLanguages(languagesFor(width, height))
  const nodes: Node[] = []
  const links: [number, number][] = []
  const inside = ({ x, y }: Point) =>
    x >= MARGIN.x && x <= width - MARGIN.x && y >= MARGIN.y && y <= height - MARGIN.y

  /** Random places until one is far enough from the others, or else the best of them. */
  const place = (candidate: () => Point, others: Point[], distance: number): Point => {
    let best = { x: width / 2, y: height / 2 }
    let room = -1
    for (let i = 0; i < 30 && room < distance; i++) {
      const point = candidate()
      if (!inside(point)) continue
      // Words are wide and low, so they need more room sideways.
      const free = Math.min(
        ...others.map((other) => Math.hypot(point.x - other.x, (point.y - other.y) * 2.5)),
        distance,
      )
      if (free > room) {
        best = point
        room = free
      }
    }
    return best
  }
  const anywhere = () => ({
    x: between(MARGIN.x, width - MARGIN.x),
    y: between(MARGIN.y, height - MARGIN.y),
  })
  const add = (word: string, size: number, strength: number, { x, y }: Point) =>
    nodes.push({
      ...{ word, size, strength, x, y, homeX: x, homeY: y },
      ...{ vx: between(-0.12, 0.12), vy: between(-0.12, 0.12), pushX: 0, pushY: 0 },
    }) - 1

  const cell = Math.sqrt((width * height) / phrases.length)
  for (let m = 0; m < MEANINGS; m++) {
    add('', between(5, 8), between(0.6, 1), place(anywhere, nodes, cell))
  }
  const dots = phrases.map(() =>
    add('', between(2.2, 4.8), between(0.4, 1), place(anywhere, nodes, cell)),
  )
  phrases.forEach((phrase, i) => {
    const { x, y } = nodes[dots[i]]
    const near = () => ({ x: x + bell() * cell, y: y + bell() * cell })
    phrase.forEach((word, m) => {
      const id = add(word, between(0.8, 1.3), between(0.45, 1), place(near, nodes, 90))
      links.push([id, dots[i]], [id, m])
    })
  })
  return { width, height, nodes, links }
}

/** Stretches the network to a new page size. A new one only if the number of languages changes. */
export function resizeNetwork(old: Network, width: number, height: number): Network {
  if (!old.width || !old.height || languagesFor(old.width, old.height) !== languagesFor(width, height)) {
    return buildNetwork(width, height)
  }
  const fitX = (x: number) => clamp((x * width) / old.width, MARGIN.x, width - MARGIN.x)
  const fitY = (y: number) => clamp((y * height) / old.height, MARGIN.y, height - MARGIN.y)
  const nodes = old.nodes.map((node) => ({
    ...node,
    x: fitX(node.x),
    y: fitY(node.y),
    homeX: fitX(node.homeX),
    homeY: fitY(node.homeY),
  }))
  return { width, height, nodes, links: old.links }
}

/** Moves every node: a random wander, a pull back home and a push away from the pointer. */
export function moveNetwork(network: Network, elapsed: number, pointer: Point | null): void {
  // In frames of 1/60 s, so that the speed is the same on every screen.
  const frames = Math.min(elapsed / (1000 / 60), 3)
  const drag = 0.97 ** frames
  const keep = 0.995 ** frames
  const kick = 0.0025 * Math.sqrt(frames)
  for (const node of network.nodes) {
    node.pushX = node.pushX * keep + between(-kick, kick)
    node.pushY = node.pushY * keep + between(-kick, kick)
    let ax = (node.homeX - node.x) * 0.0009 + node.pushX
    let ay = (node.homeY - node.y) * 0.0009 + node.pushY
    if (pointer) {
      const dx = node.x - pointer.x
      const dy = node.y - pointer.y
      const near = dx * dx + dy * dy
      if (near < 200 ** 2) {
        ax += (dx / Math.max(near, 400)) * 4
        ay += (dy / Math.max(near, 400)) * 4
      }
    }
    node.vx = (node.vx + ax * frames) * drag
    node.vy = (node.vy + ay * frames) * drag
    node.x = clamp(node.x + node.vx * frames, MARGIN.x, network.width - MARGIN.x)
    node.y = clamp(node.y + node.vy * frames, MARGIN.y, network.height - MARGIN.y)
  }
}
