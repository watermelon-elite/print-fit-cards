import 'fake-indexeddb/auto'
import { expect, test, vi } from 'vitest'
import { strToU8, zipSync } from 'fflate'
import { decode, snapshot } from '../src/card'
import { blank, newJob, uid } from '../src/recipe'
import { empty, stage } from '../src/records'

const archive = (data: unknown) => zipSync({ 'records.json': strToU8(JSON.stringify(data)) })

test('a transient IndexedDB error does not disable further saves in the tab', async () => {
  vi.resetModules()
  const { library, lock } = await import('../src/records')
  const open = vi.spyOn(indexedDB, 'open').mockImplementationOnce(() => {
    throw new DOMException('Storage temporarily blocked', 'SecurityError')
  })
  try {
    await expect(library()).rejects.toThrow('Storage temporarily blocked')
    const r = blank()
    await lock(r)
    expect((await library()).recipes).toContainEqual(r)
  } finally {
    open.mockRestore()
  }
})

test('forks can arrive out of order, but cannot form a cycle or reference a missing recipe', async () => {
  const root = blank()
  const child = { ...blank(), parent: root.id }
  const grandchild = { ...blank(), parent: child.id }
  const lib = { ...empty(), recipes: [grandchild, root, child] }
  expect((await stage(archive(lib))).lib).toEqual(lib)
  root.parent = uid()
  await expect(stage(archive(lib))).rejects.toThrow(/recipe/i)
  root.parent = grandchild.id
  await expect(stage(archive(lib))).rejects.toThrow(/cycle/i)
})

test('rejects corrupt text instead of silently replacing bytes in notebook notes', async () => {
  const records = strToU8(JSON.stringify({ ...empty(), recipes: [{ ...blank(), notes: '~' }] }))
  records[records.indexOf(126)] = 255
  await expect(stage(zipSync({ 'records.json': records }))).rejects.toThrow(/UTF-8/)
})

test('staging reads backup files only after checking the size', async () => {
  const bytes = archive(empty())
  const file = new Blob([bytes.slice().buffer])
  expect((await stage(file)).lib).toEqual(empty())
  vi.spyOn(file, 'size', 'get').mockReturnValue(130 * 1024 * 1024)
  const read = vi.spyOn(file, 'arrayBuffer')
  await expect(stage(file)).rejects.toThrow(/size limit/i)
  expect(read).not.toHaveBeenCalled()
})

test('snapshots require matching geometry and six results in station order', () => {
  const r = blank()
  const j = newJob(r)
  j.observations[5].fit = 'loose'
  expect(decode(snapshot(r, j)).job?.observations[5].fit).toBe('loose')
  expect(() => snapshot(blank(), j)).toThrow(/recipe/i)
  j.observations.reverse()
  expect(() => snapshot(r, j)).toThrow(/station/i)
  j.observations.pop()
  expect(() => snapshot(r, j)).toThrow(/station/i)
})
