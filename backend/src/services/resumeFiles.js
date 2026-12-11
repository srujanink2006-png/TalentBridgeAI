import fs from 'node:fs/promises';
import path from 'node:path';
import pdf from 'pdf-parse/lib/pdf-parse.js';
import mammoth from 'mammoth';
import yauzl from 'yauzl';

const maxArchiveEntries = 512;
const maxArchiveEntryBytes = 10 * 1024 * 1024;
const maxArchiveExpandedBytes = 25 * 1024 * 1024;
const requiredDocxEntries = new Set(['[Content_Types].xml', 'word/document.xml']);

function invalidResume(message) {
  return Object.assign(new Error(message), { code: 'INVALID_RESUME_FILE' });
}

async function validateDocxArchive(filePath) {
  const zipFile = await yauzl.openPromise(filePath, {
    autoClose: false,
    validateEntrySizes: true,
    decodeStrings: true
  });
  let entryCount = 0;
  let expandedBytes = 0;
  const seenEntries = new Set();
  const foundRequiredEntries = new Set();

  try {
    for await (const entry of zipFile.eachEntry()) {
      entryCount += 1;
      if (entryCount > maxArchiveEntries) {
        throw invalidResume('DOCX archive contains too many entries.');
      }

      const name = entry.fileName.replace(/\\/g, '/');
      if (name.startsWith('/') || name.split('/').includes('..')) {
        throw invalidResume('DOCX archive contains an unsafe entry path.');
      }
      const normalizedName = name.toLowerCase();
      if (seenEntries.has(normalizedName)) {
        throw invalidResume('DOCX archive contains duplicate entries.');
      }
      seenEntries.add(normalizedName);

      if (entry.generalPurposeBitFlag & 1) {
        throw invalidResume('Encrypted DOCX files are not supported.');
      }
      if (entry.uncompressedSize > maxArchiveEntryBytes) {
        throw invalidResume('DOCX archive entry is too large.');
      }
      expandedBytes += entry.uncompressedSize;
      if (expandedBytes > maxArchiveExpandedBytes) {
        throw invalidResume('DOCX archive expands beyond the supported size.');
      }

      if (requiredDocxEntries.has(name)) foundRequiredEntries.add(name);
      if (name.endsWith('/')) {
        if (entry.uncompressedSize !== 0) {
          throw invalidResume('DOCX archive directory entry is invalid.');
        }
        continue;
      }

      let actualEntryBytes = 0;
      const stream = await zipFile.openReadStreamPromise(entry);
      for await (const chunk of stream) {
        actualEntryBytes += chunk.length;
        if (actualEntryBytes > maxArchiveEntryBytes) {
          throw invalidResume('DOCX archive entry expands beyond the supported size.');
        }
        if (expandedBytes - entry.uncompressedSize + actualEntryBytes > maxArchiveExpandedBytes) {
          throw invalidResume('DOCX archive expands beyond the supported size.');
        }
      }
      if (actualEntryBytes !== entry.uncompressedSize) {
        throw invalidResume('DOCX archive entry size is invalid.');
      }
      expandedBytes += actualEntryBytes - entry.uncompressedSize;
    }
  } finally {
    zipFile.close();
  }

  if ([...requiredDocxEntries].some(name => !foundRequiredEntries.has(name))) {
    throw invalidResume('The file is not a supported DOCX document.');
  }
}

export async function extractResumeText(filePath) {
  const extension = path.extname(filePath).toLowerCase();
  const handle = await fs.open(filePath, 'r');
  let prefix;
  try {
    const length = extension === '.pdf' ? 1024 : 4;
    prefix = Buffer.alloc(length);
    const { bytesRead } = await handle.read(prefix, 0, length, 0);
    prefix = prefix.subarray(0, bytesRead);
  } finally {
    await handle.close();
  }

  if (extension === '.pdf') {
    if (prefix.indexOf(Buffer.from('%PDF-')) < 0) {
      throw invalidResume('The uploaded file does not contain a PDF signature.');
    }
    const pdfBytes = await fs.readFile(filePath);
    const data = await pdf(new Uint8Array(pdfBytes));
    return data.text;
  }

  if (extension === '.docx') {
    if (prefix.length < 4 || prefix[0] !== 0x50 || prefix[1] !== 0x4b || prefix[2] !== 0x03 || prefix[3] !== 0x04) {
      throw invalidResume('The uploaded file does not contain a DOCX archive signature.');
    }
    await validateDocxArchive(filePath);
    const data = await mammoth.extractRawText({ path: filePath });
    return data.value;
  }

  throw invalidResume('Only PDF and DOCX resumes are supported.');
}
