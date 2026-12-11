const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs/promises');
const os = require('os');
const path = require('path');
const { Readable } = require('stream');

test('multipart uploads enforce limits, reject unsupported files and clean only staging', async t => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'quorum-upload-test-'));
  process.env.UPLOADS_DIR = root;
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  assert.doesNotThrow(() => require('../src/routes/empresaRoutes'));
  const { createUpload, withUploadedFileCleanup, moveUploadedFile, cleanupUploadedFiles } = require('../src/utils/uploadFiles');
  const upload = require('../src/middleware/meetingUpload').single('archivo');
  const employeeDocumentUpload = require('../src/middleware/employeeSpreadsheetUpload').array('archivo', 20);
  const submit = (middleware, name, mime, content) => new Promise((resolve, reject) => {
    const boundary = 'quorum-test-boundary';
    const body = Buffer.from('--' + boundary + '\r\nContent-Disposition: form-data; name="archivo"; filename="' + name + '"\r\nContent-Type: ' + mime + '\r\n\r\n' + content + '\r\n--' + boundary + '--\r\n');
    const req = Readable.from([body]);
    req.headers = { 'content-type': 'multipart/form-data; boundary=' + boundary, 'content-length': String(body.length) };
    req.method = 'POST';
    middleware(req, {}, error => error ? reject(error) : resolve(req));
  });
  const submitImages = files => new Promise((resolve, reject) => {
    const boundary = 'quorum-image-test-boundary';
    const segments = files.flatMap(file => [
      Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="imagenes"; filename="${file.name}"\r\nContent-Type: ${file.mime}\r\n\r\n`),
      Buffer.from(file.content),
      Buffer.from('\r\n')
    ]);
    segments.push(Buffer.from(`--${boundary}--\r\n`));
    const body = Buffer.concat(segments);
    const req = Readable.from([body]);
    req.headers = { 'content-type': 'multipart/form-data; boundary=' + boundary, 'content-length': String(body.length) };
    req.method = 'POST';
    require('../src/middleware/employeeMeetingImageUpload')(req, {}, error => error ? reject(error) : resolve(req));
  });
  await assert.rejects(submit(upload, 'unsafe.exe', 'application/octet-stream', 'dummy'));
  await assert.rejects(submit(createUpload({ limits: { fileSize: 16 } }).single('archivo'), 'large.pdf', 'application/pdf', 'x'.repeat(32)), { code: 'LIMIT_FILE_SIZE' });
  const employeeDocument = await submit(employeeDocumentUpload, 'minutes.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'dummy-docx');
  assert.equal(employeeDocument.files.length, 1);
  assert.equal(path.dirname(employeeDocument.files[0].path), path.join(root, '.staging'));
  await cleanupUploadedFiles(employeeDocument);
  await assert.rejects(submit(employeeDocumentUpload, 'malware.exe', 'application/octet-stream', 'dummy'));
  const req = await submit(upload, 'report.pdf', 'application/pdf', 'dummy-pdf');
  assert.equal(path.dirname(req.file.path), path.join(root, '.staging'));
  const failure = new Error('Simulated persistence failure');
  let received;
  await withUploadedFileCleanup(async () => { throw failure; })(req, {}, error => { received = error; });
  assert.equal(received, failure);
  await assert.rejects(fs.stat(req.file.path), { code: 'ENOENT' });
  const success = await submit(upload, 'report.pdf', 'application/pdf', 'dummy-pdf');
  const destination = path.join(root, 'saved.pdf');
  await withUploadedFileCleanup(async current => moveUploadedFile(current.file, destination))(success, {}, error => assert.fail(error.message));
  assert.equal(await fs.readFile(destination, 'utf8'), 'dummy-pdf');
  const fourImages = await submitImages(Array.from({ length: 4 }, (_, index) => ({
    name: `evidence-${index}.png`,
    mime: 'image/png',
    content: 'image'
  })));
  assert.equal(fourImages.files.length, 4);
  await cleanupUploadedFiles(fourImages);
  await assert.rejects(
    submitImages(Array.from({ length: 5 }, (_, index) => ({
      name: `evidence-${index}.png`,
      mime: 'image/png',
      content: 'image'
    }))),
    error => error.code === 'LIMIT_FILE_COUNT' && error.statusCode === 400
  );
});

test('Hostinger uploads use a stable path and recover old files without replacing data', async t => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'quorum-hostinger-uploads-test-'));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  const { getDefaultUploadsRoot, getHostingerDomainRoot, copyVersionFiles } = require('../src/config/uploads');
  const appRoot = path.join(root, 'hbuilds', 'versions', 'release-1', 'nodejs');
  const stableUploads = path.join(root, 'quorum-uploads');
  assert.equal(getHostingerDomainRoot(appRoot), root);
  assert.equal(getDefaultUploadsRoot(appRoot), stableUploads);

  const oldUploads = path.join(appRoot, 'uploads');
  const meetingFiles = path.join(oldUploads, 'reuniones', 'meeting-1');
  await fs.mkdir(meetingFiles, { recursive: true });
  await fs.writeFile(path.join(meetingFiles, 'old.pdf'), 'recover me');
  await fs.mkdir(path.join(oldUploads, '.trash'), { recursive: true });
  await fs.writeFile(path.join(oldUploads, '.trash', 'quarantined.pdf'), 'skip');
  const existingFile = path.join(stableUploads, 'reuniones', 'meeting-1', 'existing.pdf');
  await fs.mkdir(path.dirname(existingFile), { recursive: true });
  await fs.writeFile(existingFile, 'keep current');
  await fs.writeFile(path.join(meetingFiles, 'existing.pdf'), 'do not overwrite');

  const result = await copyVersionFiles(oldUploads, stableUploads);
  assert.equal(result.copied, 1);
  assert.equal(await fs.readFile(path.join(stableUploads, 'reuniones', 'meeting-1', 'old.pdf'), 'utf8'), 'recover me');
  assert.equal(await fs.readFile(existingFile, 'utf8'), 'keep current');
  await assert.rejects(fs.stat(path.join(stableUploads, '.trash', 'quarantined.pdf')), { code: 'ENOENT' });
  assert.equal(await fs.readFile(path.join(meetingFiles, 'old.pdf'), 'utf8'), 'recover me');
});
