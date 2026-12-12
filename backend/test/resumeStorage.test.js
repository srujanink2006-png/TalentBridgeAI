import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { createResumeStorage } from '../src/config/resumeStorage.js';
import { createResumeStorageGuard } from '../src/middleware/resumeStorage.js';

test('enables resume storage for a writable configured directory', t => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'talentbridge-resume-storage-'));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));

  const storage = createResumeStorage({
    nodeEnv: 'production',
    configuredDirectory: directory
  });

  assert.equal(storage.available, true);
  assert.equal(storage.directory, directory);
  assert.deepEqual(fs.readdirSync(directory), []);
});

test('disables resume storage without creating a fallback when the configured directory is denied', () => {
  const operations = [];
  const deniedFileSystem = {
    mkdirSync() {
      operations.push('mkdir');
      throw Object.assign(new Error('Permission denied'), { code: 'EACCES' });
    },
    chmodSync() {
      operations.push('chmod');
    },
    writeFileSync() {
      operations.push('write');
    },
    unlinkSync() {
      operations.push('unlink');
    }
  };

  const storage = createResumeStorage({
    nodeEnv: 'production',
    configuredDirectory: path.join(os.tmpdir(), 'unavailable-resume-storage'),
    fileSystem: deniedFileSystem
  });

  assert.equal(storage.available, false);
  assert.equal(storage.directory, null);
  assert.equal(storage.error.code, 'EACCES');
  assert.deepEqual(operations, ['mkdir']);
});

test('disables resume storage in production when no persistent directory is configured', () => {
  const deniedFileSystem = {
    mkdirSync() {
      assert.fail('Must not create a development or ephemeral fallback directory.');
    }
  };

  const storage = createResumeStorage({
    nodeEnv: 'production',
    configuredDirectory: '',
    defaultDirectory: path.join(os.tmpdir(), 'resume-storage-fallback'),
    fileSystem: deniedFileSystem
  });

  assert.equal(storage.available, false);
  assert.equal(storage.directory, null);
  assert.match(storage.error.message, /RESUME_STORAGE_DIR/);
});

test('never selects the local fallback on Render when NODE_ENV is unset', () => {
  const deniedFileSystem = {
    mkdirSync() {
      assert.fail('Must not create a local fallback directory on Render.');
    }
  };

  const storage = createResumeStorage({
    nodeEnv: undefined,
    isRender: true,
    configuredDirectory: '',
    defaultDirectory: path.join(os.tmpdir(), 'render-resume-storage-fallback'),
    fileSystem: deniedFileSystem
  });

  assert.equal(storage.available, false);
  assert.equal(storage.directory, null);
});

test('returns HTTP 503 for resume features when storage is unavailable', () => {
  const message = 'Resume storage is unavailable.';
  let responseStatus;
  let responseBody;
  let continued = false;
  const response = {
    status(status) {
      responseStatus = status;
      return this;
    },
    json(body) {
      responseBody = body;
      return this;
    }
  };

  createResumeStorageGuard({ isAvailable: false, message })({}, response, () => {
    continued = true;
  });

  assert.equal(responseStatus, 503);
  assert.deepEqual(responseBody, { message });
  assert.equal(continued, false);
});

test('continues requests to resume features when storage is available', () => {
  let continued = false;
  createResumeStorageGuard({ isAvailable: true })({}, {}, () => {
    continued = true;
  });
  assert.equal(continued, true);
});
