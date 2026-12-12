import { crc32 } from "node:zlib";
export function zip(entries) {
  const chunks = [];
  const directory = [];
  let offset = 0;
  for (const [file, text, attributes] of entries) {
    const name = Buffer.from(file);
    const content = Buffer.from(text);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6);
    local.writeUInt32LE(crc32(content), 14);
    local.writeUInt32LE(content.length, 18);
    local.writeUInt32LE(content.length, 22);
    local.writeUInt16LE(name.length, 26);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50);
    central.writeUInt16LE(0x0314, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt32LE(crc32(content), 16);
    central.writeUInt32LE(content.length, 20);
    central.writeUInt32LE(content.length, 24);
    central.writeUInt16LE(name.length, 28);
    central.writeUInt32LE(attributes ?? 0, 38);
    central.writeUInt32LE(offset, 42);
    chunks.push(local, name, content);
    directory.push(central, name);
    offset += local.length + name.length + content.length;
  }
  const footer = Buffer.alloc(22);
  footer.writeUInt32LE(0x06054b50);
  footer.writeUInt16LE(entries.length, 8);
  footer.writeUInt16LE(entries.length, 10);
  footer.writeUInt32LE(Buffer.concat(directory).length, 12);
  footer.writeUInt32LE(offset, 16);
  return Buffer.concat([...chunks, ...directory, footer]);
}
