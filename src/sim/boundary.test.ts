import { expect, it } from 'vitest'

// Vite's glob import gives us every sim source file as a string, with no Node APIs needed.
const sources = import.meta.glob(['./**/*.ts', '!./**/*.test.ts'], {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>

const FORBIDDEN = /from ['"]pixi|\bwindow\b|\bdocument\b|Math\.random|Date\.now|performance\.now/

it('simulation never touches PixiJS, the DOM, the clock or Math.random', () => {
  expect(Object.keys(sources).length).toBeGreaterThanOrEqual(2)
  for (const [file, code] of Object.entries(sources)) {
    expect(code, file).not.toMatch(FORBIDDEN)
  }
})
