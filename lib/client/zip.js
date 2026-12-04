/**
 * A minimal ZIP writer — store only, no compression, no dependency.
 *
 * ## Why this exists
 *
 * Exporting several projects produces one form per project, and the browser will
 * not let a single click start several downloads: the first `<a download>` is
 * allowed, the rest are blocked until the user grants "automatic downloads" for
 * the origin. That permission prompt is easy to miss and, once missed, the batch
 * looks like it exported one file. Shipping the batch as one archive keeps the
 * one-file-per-project rule *inside* the download while still being exactly one
 * download.
 *
 * ## Why hand-rolled
 *
 * The client bundle is built with esbuild from this repository's own sources; a
 * zip library would be a new runtime dependency for ~130 lines of struct
 * packing. Store (method 0) is enough: the payload is UTF-8 HTML that is already
 * mostly compressible-by-nobody's-standard, and the file is opened locally, not
 * served.
 *
 * ## What it does not do
 *
 * No directory entries (the paths used here are flat), no ZIP64 (a batch is
 * capped well below 4 GiB by `MAX_REPORT_PROJECTS`), no encryption, no comments.
 */
/** CRC-32 lookup table, built once per page load (256 entries, trivial cost). */
const CRC_TABLE = (() => {
    const table = new Uint32Array(256);
    for (let index = 0; index < 256; index += 1) {
        let value = index;
        for (let bit = 0; bit < 8; bit += 1)
            value = value & 1 ? 0xEDB88320 ^ (value >>> 1) : value >>> 1;
        table[index] = value >>> 0;
    }
    return table;
})();
function crc32(bytes) {
    let crc = 0xFFFFFFFF;
    for (let index = 0; index < bytes.length; index += 1) {
        crc = CRC_TABLE[(crc ^ bytes[index]) & 0xFF] ^ (crc >>> 8);
    }
    return (crc ^ 0xFFFFFFFF) >>> 0;
}
/** Growable byte buffer; the archive is assembled member by member. */
class ByteSink {
    parts = [];
    size = 0;
    get length() {
        return this.size;
    }
    push(bytes) {
        this.parts.push(bytes);
        this.size += bytes.length;
    }
    /** Little-endian integer of `width` bytes (1, 2 or 4). */
    pushInt(value, width) {
        const bytes = new Uint8Array(width);
        for (let index = 0; index < width; index += 1)
            bytes[index] = (value >>> (8 * index)) & 0xFF;
        this.push(bytes);
    }
    concat() {
        const out = new Uint8Array(this.size);
        let offset = 0;
        for (const part of this.parts) {
            out.set(part, offset);
            offset += part.length;
        }
        return out;
    }
}
/**
 * MS-DOS date and time, the only timestamp a ZIP stores.
 *
 * Years before 1980 cannot be represented, and the ZIP epoch starts there; a
 * clock set that far back is a broken machine rather than a real export date, so
 * it is clamped instead of throwing at the end of a successful export.
 */
function dosStamp(at) {
    const year = Math.max(1980, at.getFullYear());
    const time = (at.getHours() << 11) | (at.getMinutes() << 5) | Math.floor(at.getSeconds() / 2);
    const date = ((year - 1980) << 9) | ((at.getMonth() + 1) << 5) | at.getDate();
    return { time, date };
}
/** UTF-8 bytes of a member name; ZIP paths are always `/`-separated. */
function nameBytes(name) {
    return new TextEncoder().encode(name.replace(/\\/g, '/').replace(/^\/+/, ''));
}
/**
 * Pack the entries into one archive.
 *
 * Entry order is preserved, so the download lists the projects in the order the
 * reader selected them.
 */
export function buildZip(entries, at = new Date()) {
    const encoder = new TextEncoder();
    const { time, date } = dosStamp(at);
    // General-purpose bit 11 marks the names as UTF-8. Without it a Chinese file
    // name is decoded as CP437 by some tools and shows up as mojibake.
    const flags = 0x0800;
    const local = new ByteSink();
    const central = new ByteSink();
    const offsets = [];
    for (const entry of entries) {
        const name = nameBytes(entry.name);
        const data = encoder.encode(entry.content);
        const crc = crc32(data);
        offsets.push(local.length);
        local.pushInt(0x04034B50, 4); // local file header
        local.pushInt(20, 2); // version needed to extract (2.0)
        local.pushInt(flags, 2);
        local.pushInt(0, 2); // method: store
        local.pushInt(time, 2);
        local.pushInt(date, 2);
        local.pushInt(crc, 4);
        local.pushInt(data.length, 4); // compressed size
        local.pushInt(data.length, 4); // uncompressed size
        local.pushInt(name.length, 2);
        local.pushInt(0, 2); // extra field length
        local.push(name);
        local.push(data);
    }
    let centralSize = 0;
    for (const [index, entry] of entries.entries()) {
        const name = nameBytes(entry.name);
        const data = encoder.encode(entry.content);
        const before = central.length;
        central.pushInt(0x02014B50, 4); // central directory header
        central.pushInt(20, 2); // version made by
        central.pushInt(20, 2); // version needed
        central.pushInt(flags, 2);
        central.pushInt(0, 2); // method: store
        central.pushInt(time, 2);
        central.pushInt(date, 2);
        central.pushInt(crc32(data), 4);
        central.pushInt(data.length, 4);
        central.pushInt(data.length, 4);
        central.pushInt(name.length, 2);
        central.pushInt(0, 2); // extra field length
        central.pushInt(0, 2); // comment length
        central.pushInt(0, 2); // disk number start
        central.pushInt(0, 2); // internal attributes
        central.pushInt(0, 4); // external attributes
        central.pushInt(offsets[index], 4);
        central.push(name);
        centralSize += central.length - before;
    }
    const directory = central.concat();
    const out = local;
    const directoryOffset = out.length;
    out.push(directory);
    out.pushInt(0x06054B50, 4); // end of central directory
    out.pushInt(0, 2); // this disk
    out.pushInt(0, 2); // disk with the central directory
    out.pushInt(entries.length, 2);
    out.pushInt(entries.length, 2);
    out.pushInt(centralSize, 4);
    out.pushInt(directoryOffset, 4);
    out.pushInt(0, 2); // comment length
    const bytes = out.concat();
    // `Uint8Array<ArrayBufferLike>` is not a `BlobPart` under the DOM typings, even
    // though every byte here is a fresh non-shared buffer.
    return new Blob([bytes], { type: 'application/zip' });
}
