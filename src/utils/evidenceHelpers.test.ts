import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildEvidenceStoragePath,
  computeResizeDimensions,
  formatFileSize,
  fromDbPhotoCategory,
  getExtensionForMimeType,
  isRenderableEvidenceUrl,
  MAX_UPLOAD_SIZE_BYTES,
  toDbPhotoCategory,
  validateEvidenceFile,
} from './evidenceHelpers.ts';

test('toDbPhotoCategory and fromDbPhotoCategory round-trip hyphen and underscore values', () => {
  assert.equal(toDbPhotoCategory('before'), 'before');
  assert.equal(toDbPhotoCategory('damage'), 'damage');
  assert.equal(toDbPhotoCategory('in-progress'), 'in_progress');
  assert.equal(toDbPhotoCategory('replaced-part'), 'replaced_part');
  assert.equal(toDbPhotoCategory('after'), 'after');

  assert.equal(fromDbPhotoCategory('in_progress'), 'in-progress');
  assert.equal(fromDbPhotoCategory('replaced_part'), 'replaced-part');
  assert.equal(fromDbPhotoCategory('damage'), 'damage');
  assert.equal(fromDbPhotoCategory('after'), 'after');
  assert.equal(fromDbPhotoCategory('unknown'), 'before');
});

test('validateEvidenceFile allows valid jpeg/png/webp up to 10MB and rejects unsafe types or oversize', () => {
  assert.deepEqual(validateEvidenceFile({ type: 'image/jpeg', size: 250_000 }), { valid: true });
  assert.deepEqual(validateEvidenceFile({ type: 'image/png', size: 1_000_000 }), { valid: true });
  assert.deepEqual(validateEvidenceFile({ type: 'image/webp', size: MAX_UPLOAD_SIZE_BYTES }), { valid: true });

  const svg = validateEvidenceFile({ type: 'image/svg+xml', size: 1024 });
  assert.equal(svg.valid, false);

  const empty = validateEvidenceFile({ type: 'image/jpeg', size: 0 });
  assert.equal(empty.valid, false);

  const tooBig = validateEvidenceFile({ type: 'image/png', size: MAX_UPLOAD_SIZE_BYTES + 1 });
  assert.equal(tooBig.valid, false);
});

test('buildEvidenceStoragePath creates tenant-isolated path and blocks traversal characters', () => {
  const path = buildEvidenceStoragePath(
    '11111111-1111-1111-1111-111111111111',
    '22222222-2222-2222-2222-222222222222',
    '33333333-3333-3333-3333-333333333333',
    'webp'
  );
  assert.equal(
    path,
    '11111111-1111-1111-1111-111111111111/22222222-2222-2222-2222-222222222222/33333333-3333-3333-3333-333333333333.webp'
  );

  assert.throws(() =>
    buildEvidenceStoragePath('../other-biz', 'job-1', 'file-1', 'jpg')
  );
  assert.throws(() =>
    buildEvidenceStoragePath('biz-1', 'job/nested', 'file-1', 'png')
  );
});

test('computeResizeDimensions preserves aspect ratio and never upscales smaller images', () => {
  assert.deepEqual(computeResizeDimensions(1200, 900, 1600), { width: 1200, height: 900 });
  assert.deepEqual(computeResizeDimensions(4000, 3000, 1600), { width: 1600, height: 1200 });
  assert.deepEqual(computeResizeDimensions(1800, 3600, 1600), { width: 800, height: 1600 });
});

test('getExtensionForMimeType, formatFileSize, and isRenderableEvidenceUrl behave safely', () => {
  assert.equal(getExtensionForMimeType('image/webp'), 'webp');
  assert.equal(getExtensionForMimeType('image/png'), 'png');
  assert.equal(getExtensionForMimeType('image/jpeg'), 'jpg');

  assert.equal(formatFileSize(512), '512 B');
  assert.equal(formatFileSize(438_272), '428 KB');
  assert.equal(formatFileSize(1_572_864), '1.5 MB');
  assert.equal(formatFileSize(null), '');

  assert.equal(isRenderableEvidenceUrl('data:image/webp;base64,AAA'), true);
  assert.equal(isRenderableEvidenceUrl('blob:http://localhost:3000/abc'), true);
  assert.equal(isRenderableEvidenceUrl('https://xyz.supabase.co/storage/v1/object/sign/repair-evidence/a/b/c.webp?token=1'), true);
  assert.equal(isRenderableEvidenceUrl('javascript:alert(1)'), false);
  assert.equal(isRenderableEvidenceUrl('/demo/before.png'), false);
  assert.equal(isRenderableEvidenceUrl(''), false);
});
