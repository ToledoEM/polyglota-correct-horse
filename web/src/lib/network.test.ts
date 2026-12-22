import { describe, expect, it } from 'vitest'
import { buildNetwork, MEANINGS, moveNetwork, PHRASES, resizeNetwork, type Network } from './network'

const inside = ({ nodes, width, height }: Network) =>
  nodes.every(({ x, y }) => x >= 0 && x <= width && y >= 0 && y <= height)

describe('background network', () => {
  const full = buildNetwork(1400, 900)

  it('has every word, language and meaning', () => {
    expect(PHRASES).toHaveLength(11)
    expect(full.nodes.filter((node) => node.word)).toHaveLength(44)
    expect(full.nodes.filter((node) => !node.word)).toHaveLength(15)
    expect(full.links).toHaveLength(88)
  })

  it('is bipartite: every line joins a word to a dot', () => {
    for (const [word, dot] of full.links) {
      expect(full.nodes[word].word).not.toBe('')
      expect(full.nodes[dot].word).toBe('')
    }
  })

  it('gives each word one language and one meaning', () => {
    full.nodes.forEach((node, id) => {
      const dots = full.links.filter(([word]) => word === id).map(([, dot]) => dot)
      expect(dots.filter((dot) => dot < MEANINGS)).toHaveLength(node.word ? 1 : 0)
      expect(dots.filter((dot) => dot >= MEANINGS)).toHaveLength(node.word ? 1 : 0)
    })
  })

  it('shows fewer languages on a phone, with English', () => {
    const words = buildNetwork(390, 800).nodes.map((node) => node.word)
    expect(words.filter(Boolean)).toHaveLength(20)
    expect(words).toContain('horse')
  })

  it('is different every time', () => {
    const places = (network: Network) => network.nodes.map(({ x, y }) => [x, y])
    expect(places(buildNetwork(1400, 900))).not.toEqual(places(full))
  })

  it('keeps words apart', () => {
    for (let run = 0; run < 50; run++) {
      const words = buildNetwork(1400, 900).nodes.filter((node) => node.word)
      const touching = words.filter((a, i) =>
        words.some((b, j) => j > i && Math.abs(a.x - b.x) < 40 && Math.abs(a.y - b.y) < 14),
      )
      expect(touching.length).toBeLessThanOrEqual(2)
    }
  })

  it('keeps its shape when the page size changes a little', () => {
    const wider = resizeNetwork(full, 1500, 900)
    expect(inside(wider)).toBe(true)
    expect(wider.nodes.map((node) => node.word)).toEqual(full.nodes.map((node) => node.word))
    expect(wider.nodes[0].homeY).toBe(full.nodes[0].homeY)
    expect(inside(resizeNetwork(full, 390, 800))).toBe(true)
    expect(resizeNetwork(buildNetwork(0, 0), 1400, 900).nodes).toHaveLength(59)
  })

  it.each([
    [320, 480],
    [390, 800],
    [900, 700],
    [2400, 1200],
  ])('stays inside %i x %i while it moves', (width, height) => {
    const network = buildNetwork(width, height)
    expect(inside(network)).toBe(true)
    const start = network.nodes.map((node) => node.x)
    for (let t = 0; t < 60_000; t += 16) moveNetwork(network, 16, { x: width / 2, y: height / 2 })
    expect(inside(network)).toBe(true)
    expect(network.nodes.map((node) => node.x)).not.toEqual(start)
  })
})
