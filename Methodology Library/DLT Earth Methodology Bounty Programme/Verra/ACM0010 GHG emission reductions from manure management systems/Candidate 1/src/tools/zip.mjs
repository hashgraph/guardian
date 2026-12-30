/** Minimal ZIP reader and deterministic writer (deflate, fixed date), without dependencies. */
import zlib from 'node:zlib';

export function readZip(buffer) {
    let end = buffer.length - 22;
    while (end >= 0 && buffer.readUInt32LE(end) !== 0x06054b50) { end--; }
    if (end < 0) { throw new Error('not a ZIP file'); }
    const files = new Map();
    let at = buffer.readUInt32LE(end + 16);
    for (let n = buffer.readUInt16LE(end + 10); n > 0; n--) {
        const method = buffer.readUInt16LE(at + 10); const size = buffer.readUInt32LE(at + 20);
        const nameLength = buffer.readUInt16LE(at + 28); const skip = buffer.readUInt16LE(at + 30) + buffer.readUInt16LE(at + 32);
        const local = buffer.readUInt32LE(at + 42); const name = buffer.toString('utf8', at + 46, at + 46 + nameLength);
        const start = local + 30 + buffer.readUInt16LE(local + 26) + buffer.readUInt16LE(local + 28);
        if (!name.endsWith('/')) {
            const data = buffer.subarray(start, start + size);
            files.set(name, method === 8 ? zlib.inflateRawSync(data) : Buffer.from(data));
        }
        at += 46 + nameLength + skip;
    }
    return files;
}

export function writeZip(files) {
    const parts = []; const central = []; let offset = 0;
    for (const [name, content] of files) {
        const raw = Buffer.isBuffer(content) ? content : Buffer.from(content); const data = zlib.deflateRawSync(raw, { level: 9 });
        const file = Buffer.from(name); const head = Buffer.alloc(30);
        head.writeUInt32LE(0x04034b50, 0); head.writeUInt16LE(20, 4); head.writeUInt16LE(0x0800, 6); head.writeUInt16LE(8, 8); head.writeUInt16LE(0, 10); head.writeUInt16LE(0x21, 12);
        head.writeUInt32LE(zlib.crc32(raw), 14); head.writeUInt32LE(data.length, 18); head.writeUInt32LE(raw.length, 22); head.writeUInt16LE(file.length, 26);
        const entry = Buffer.alloc(46);
        entry.writeUInt32LE(0x02014b50, 0); entry.writeUInt16LE(20, 4); head.copy(entry, 6, 4, 30); entry.writeUInt32LE(offset, 42);
        parts.push(head, file, data); central.push(entry, file); offset += 30 + file.length + data.length;
    }
    const directory = Buffer.concat(central); const end = Buffer.alloc(22);
    end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.size, 8); end.writeUInt16LE(files.size, 10); end.writeUInt32LE(directory.length, 12); end.writeUInt32LE(offset, 16);
    return Buffer.concat([...parts, directory, end]);
}
