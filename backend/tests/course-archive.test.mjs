import assert from 'node:assert/strict';
import test from 'node:test';
import { crc32 } from 'node:zlib';
import { readCourseArchive } from '../src/learning/course-archive.ts';

// Stored ZIP entries are sufficient to exercise the archive directory and path handling.
function zip(entries) {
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

test('course ZIP preserves source bytes and validates manifest references', async () => {
  const path = 'Органика/Спирты/Этанол/Конспект.md';
  const manifest = { schemaVersion: 1, title: 'Химия', subject: 'chemistry', unclassified: [],
    sections: [{ title: 'Органика', children: [{ type: 'lesson', title: 'Этанол', materials: [{ type: 'file', title: 'Конспект', path }] }] }] };
  const result = await readCourseArchive(zip([['course.json', JSON.stringify(manifest)], [path, 'Исходный конспект']]));
  assert.equal(result.files.get(path).toString(), 'Исходный конспект');
  assert.equal(result.manifest.sections[0].children[0].title, 'Этанол');
  await assert.rejects(readCourseArchive(zip([['course.json', JSON.stringify(manifest)]])), /отсутствует/);
});

test('archive rejects traversal, repeated names and symlinks', async () => {
  for (const entries of [
    [['../escape.txt', 'bad']],
    [['Органика/Этанол/конспект.txt', '1'], ['Органика/Этанол/конспект.txt', '2']],
    [['Органика/Этанол/link.txt', 'target', (0xa1ff << 16) >>> 0]],
  ]) await assert.rejects(readCourseArchive(zip(entries)), /путь|повторяется|ссылк/i);
});

test('ZIP without a manifest infers sections, topics, lessons and editable markdown', async () => {
  const result = await readCourseArchive(zip([['Органика/Спирты/Этанол/Заметки.md', '# Этанол'], ['прочее.txt', 'Отложено']]));
  const section = result.manifest.sections[0];
  assert.equal(section.title, 'Органика');
  assert.equal(section.children[0].title, 'Спирты');
  assert.equal(section.children[0].children[0].materials[0].markdown, '# Этанол');
  assert.equal(result.manifest.unclassified[0].path, 'прочее.txt');
});
