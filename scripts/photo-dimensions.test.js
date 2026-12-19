const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readPhotoDimensions, resolvePhotoDimensions } = require('./photo-dimensions');

const url = 'https://example.com/photo.jpg';
const uploadedAt = '2026-12-19T16:00:00.000Z';
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a6wkAAAAASUVORK5CYII=', 'base64');

test('unchanged photos use cached dimensions without a network request', async () => {
  const cached = { width: 600, height: 900, uploadedAt };
  assert.deepEqual(await resolvePhotoDimensions(url, uploadedAt, cached, async () => {
    throw new Error('Unexpected network request');
  }), cached);
});

test('new, replaced, legacy, and invalid cache entries are measured', async () => {
  for (const cached of [undefined, { width: 600, height: 900 },
    { width: 600, height: 900, uploadedAt: 'old' }, { width: 0, height: 900, uploadedAt }]) {
    let calls = 0;
    const result = await resolvePhotoDimensions(url, uploadedAt, cached, async () => {
      calls += 1;
      return { width: 900, height: 600 };
    });
    assert.equal(calls, 1);
    assert.deepEqual(result, { width: 900, height: 600, uploadedAt });
  }
});

test('unreadable photos fail instead of generating guessed dimensions', async () => {
  await assert.rejects(resolvePhotoDimensions(url, uploadedAt, undefined, async () => {
    throw new Error('Unreadable photo');
  }), /Unreadable photo/);
  await assert.rejects(resolvePhotoDimensions(url, uploadedAt, undefined,
    async () => ({ width: 0, height: 0 })), /Invalid image dimensions/);
});

test('large image headers retry with a larger range', async (t) => {
  const ranges = [];
  t.mock.method(global, 'fetch', async (_url, options) => {
    ranges.push(options.headers.Range);
    return new Response(ranges.length === 1 ? png.subarray(0, 12) : png, { status: 206 });
  });
  assert.deepEqual(await readPhotoDimensions(url), { width: 1, height: 1 });
  assert.deepEqual(ranges, ['bytes=0-65535', 'bytes=0-262143']);
});

test('EXIF-rotated portraits reserve the displayed width and height', async (t) => {
  const exif = Buffer.alloc(32);
  exif.write('Exif\0\0', 0);
  exif.write('II', 6);
  exif.writeUInt16LE(42, 8);
  exif.writeUInt32LE(8, 10);
  exif.writeUInt16LE(1, 14);
  exif.writeUInt16LE(0x0112, 16);
  exif.writeUInt16LE(3, 18);
  exif.writeUInt32LE(1, 20);
  exif.writeUInt16LE(6, 24);
  const jpeg = Buffer.concat([
    Buffer.from([0xff, 0xd8, 0xff, 0xe1, 0, 34]), exif,
    Buffer.from([0xff, 0xc0, 0, 17, 8, 0, 2, 0, 3, 3, 1, 0x11, 0, 2, 0x11, 0, 3, 0x11, 0, 0xff, 0xd9]),
  ]);
  t.mock.method(global, 'fetch', async () => new Response(jpeg, { status: 206 }));
  assert.deepEqual(await readPhotoDimensions(url), { width: 2, height: 3 });
});

test('a missing photo produces a useful error', async (t) => {
  t.mock.method(global, 'fetch', async () => new Response('Not found', { status: 404 }));
  await assert.rejects(readPhotoDimensions(url), /Cannot read photo dimensions \(404\)/);
});
