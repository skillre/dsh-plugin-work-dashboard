import { describe, expect, it } from 'vitest'
import { buildZip } from '../src/client/zip.js'

/**
 * Read the archive back without a zip library.
 *
 * The writer is the thing under test, so the reader here is deliberately dumb:
 * it walks the end-of-central-directory record, then each central header, and
 * checks the invariants a real unzip tool relies on. Bytes are little-endian.
 */
function readZip(bytes: Uint8Array): Array<{ name: string; crc: number; size: number; data: Uint8Array; localOffset: number }> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  // End of central directory: the last 22 bytes, since we never write a comment.
  const eocd = bytes.length - 22
  expect(view.getUint32(eocd, true)).toBe(0x06054B50)
  const count = view.getUint16(eocd + 10, true)
  const directorySize = view.getUint32(eocd + 12, true)
  const directoryOffset = view.getUint32(eocd + 16, true)
  expect(directoryOffset + directorySize).toBe(eocd)

  const entries: Array<{ name: string; crc: number; size: number; data: Uint8Array; localOffset: number }> = []
  let cursor = directoryOffset
  for (let index = 0; index < count; index += 1) {
    expect(view.getUint32(cursor, true)).toBe(0x02014B50)
    const flags = view.getUint16(cursor + 8, true)
    const method = view.getUint16(cursor + 10, true)
    const crc = view.getUint32(cursor + 16, true)
    const size = view.getUint32(cursor + 20, true)
    const nameLength = view.getUint16(cursor + 28, true)
    const extraLength = view.getUint16(cursor + 30, true)
    const commentLength = view.getUint16(cursor + 32, true)
    const localOffset = view.getUint32(cursor + 42, true)
    const name = new TextDecoder().decode(bytes.subarray(cursor + 46, cursor + 46 + nameLength))
    expect(flags & 0x0800).toBe(0x0800)
    expect(method).toBe(0)

    // The local header must agree with the directory entry.
    expect(view.getUint32(localOffset, true)).toBe(0x04034B50)
    const localNameLength = view.getUint16(localOffset + 26, true)
    const localExtraLength = view.getUint16(localOffset + 28, true)
    const dataStart = localOffset + 30 + localNameLength + localExtraLength
    const data = bytes.subarray(dataStart, dataStart + size)
    expect(new TextDecoder().decode(bytes.subarray(localOffset + 30, localOffset + 30 + localNameLength))).toBe(name)

    entries.push({ name, crc, size, data, localOffset })
    cursor += 46 + nameLength + extraLength + commentLength
  }
  expect(cursor).toBe(eocd)
  return entries
}

describe('zip archive for a multi-project export', () => {
  it('stores every form as its own UTF-8 entry', async () => {
    const files = [
      { name: '某某银行_苑炳轩_记录进展_2026-12-04.html', content: '<html>甲</html>' },
      { name: '某某集团_王振国_记录进展_2026-12-04.html', content: '<html>乙</html>' },
      { name: 'plan_李澜_记录进展_2026-12-04.html', content: '<html>丙</html>' },
    ]
    const blob = buildZip(files, new Date('2026-12-04T02:00:00Z'))
    expect(blob.type).toBe('application/zip')
    const entries = readZip(new Uint8Array(await blob.arrayBuffer()))
    expect(entries.map((entry) => entry.name)).toEqual(files.map((file) => file.name))
    for (const [index, entry] of entries.entries()) {
      expect(new TextDecoder().decode(entry.data)).toBe(files[index]!.content)
    }
  })

  it('writes a CRC every unzip tool can verify', async () => {
    // Known value: CRC-32 of "123456789" is 0xCBF43926.
    const blob = buildZip([{ name: 'a.html', content: '123456789' }])
    const entries = readZip(new Uint8Array(await blob.arrayBuffer()))
    expect(entries[0]!.crc).toBe(0xCBF43926)
  })

  it('keeps the chosen order and tolerates an empty batch', async () => {
    const ordered = readZip(new Uint8Array(await buildZip([
      { name: 'b.html', content: 'B' },
      { name: 'a.html', content: 'A' },
    ]).arrayBuffer()))
    expect(ordered.map((entry) => entry.name)).toEqual(['b.html', 'a.html'])

    const empty = readZip(new Uint8Array(await buildZip([]).arrayBuffer()))
    expect(empty).toEqual([])
  })

  it('uses a slash-separated path and never a leading one', async () => {
    const entries = readZip(new Uint8Array(await buildZip([
      { name: '\\forms\\a.html', content: 'A' },
      { name: '/b.html', content: 'B' },
    ]).arrayBuffer()))
    expect(entries.map((entry) => entry.name)).toEqual(['forms/a.html', 'b.html'])
  })
})
