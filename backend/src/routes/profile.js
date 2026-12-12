import { Router } from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { randomUUID } from 'node:crypto';
import { Application, Job, ResumeAnalysis, User } from '../models/index.js';
import { allow, protect } from '../middleware/auth.js';
import {
  resumeStorageAvailable,
  resumeStorageDirectory,
  resumeStorageUnavailableMessage
} from '../config/resumeStorage.js';
import { requireResumeStorage } from '../middleware/resumeStorage.js';
import { extractResumeText } from '../services/resumeFiles.js';
import { wrap } from '../utils/async.js';
const router = Router();
const dir = resumeStorageDirectory;
const configuredFileSizeMb = Number(process.env.MAX_FILE_SIZE_MB);
const maxFileSizeMb = Number.isFinite(configuredFileSizeMb) && configuredFileSizeMb > 0
  ? Math.min(configuredFileSizeMb, 5)
  : 5;
const storage = multer.diskStorage({
  destination(req, file, cb) {
    if (!resumeStorageAvailable || !dir) {
      return cb(Object.assign(new Error(resumeStorageUnavailableMessage), { status: 503 }));
    }
    cb(null, dir);
  },
  filename: (req, file, cb) => cb(null, `${randomUUID()}${path.extname(file.originalname).toLowerCase()}`)
});
const upload = multer({ storage, limits: { fileSize: maxFileSizeMb * 1024 * 1024, files: 1, fields: 0, parts: 1 }, fileFilter: (req, file, cb) => {
  const ext = path.extname(file.originalname).toLowerCase();
  if (!['.pdf','.docx'].includes(ext)) {
    return cb(Object.assign(new Error('Only PDF or DOCX resume files are allowed'), { status: 400 }));
  }
  cb(null, true);
}});
function storedResumePath(resumeUrl) {
  if (!resumeStorageAvailable || !resumeStorageDirectory
    || typeof resumeUrl !== 'string' || !resumeUrl.startsWith('/uploads/')) return null;
  const filename = path.basename(resumeUrl);
  if (!filename) return null;
  const resolvedDirectory = path.resolve(dir);
  const resolvedFile = path.resolve(resolvedDirectory, filename);
  return resolvedFile.startsWith(`${resolvedDirectory}${path.sep}`) ? resolvedFile : null;
}
async function removeFile(filePath) {
  if (!filePath) return;
  try {
    await fs.promises.unlink(filePath);
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
}
router.get('/', protect, wrap(async (req, res) => res.json({ profile: req.user })));
router.put('/', protect, wrap(async (req, res) => {
  const fields = ['name','headline','location','phone','skills','experience','education','companyName','companyWebsite'];
  fields.forEach(k => {
    if (req.body[k] !== undefined) {
      if (k === 'skills' && Array.isArray(req.body[k])) {
        req.user[k] = req.body[k].map(skill => String(skill).trim()).filter(Boolean).slice(0, 50);
      } else if (typeof req.body[k] === 'string') {
        req.user[k] = req.body[k].trim().slice(0, k === 'experience' || k === 'education' ? 5000 : 500);
      }
    }
  });
  await req.user.save(); res.json({ profile: req.user });
}));
router.post('/resume', protect, allow('seeker'), requireResumeStorage, upload.single('resume'), wrap(async (req, res) => {
  if (!req.file) return res.status(400).json({ message: 'Upload a PDF or DOCX resume' });
  let text;
  try {
    text = await extractResumeText(req.file.path);
  } catch (error) {
    await removeFile(req.file.path);
    console.warn(`Resume text extraction failed (${error.name || 'unknown error'}).`);
    return res.status(422).json({ message: 'We could not read this resume. Try a text-based PDF or DOCX file.' });
  }
  if (typeof text !== 'string' || text.trim().length < 80) {
    await removeFile(req.file.path);
    return res.status(422).json({ message: 'We could not extract enough text. Upload a readable PDF or DOCX resume.' });
  }

  const previousResumeUrl = req.user.resumeUrl;
  const previousResumePath = storedResumePath(previousResumeUrl);
  const previousResumeAttachedToApplication = previousResumeUrl
    ? await Application.exists({ resumeUrl: previousResumeUrl })
    : false;
  req.user.resumeUrl = `/uploads/${path.basename(req.file.path)}`;
  req.user.resumeText = text.slice(0, 30000);
  req.user.resumeFilename = path.basename(req.file.originalname).slice(0, 200);
  req.user.resumeSize = req.file.size;
  try {
    await req.user.save();
  } catch (error) {
    await removeFile(req.file.path);
    throw error;
  }
  if (previousResumePath && previousResumePath !== req.file.path && !previousResumeAttachedToApplication) {
    await removeFile(previousResumePath);
  }
  res.json({
    resumeUrl: req.user.resumeUrl,
    filename: req.user.resumeFilename,
    size: req.user.resumeSize,
    extractedCharacters: text.length,
    message: 'Resume uploaded and text extracted'
  });
}));
router.delete('/resume', protect, allow('seeker'), wrap(async (req, res) => {
  const previousResumeUrl = req.user.resumeUrl;
  const previousResumePath = storedResumePath(previousResumeUrl);
  const retainedByApplication = previousResumeUrl
    ? await Application.exists({ resumeUrl: previousResumeUrl })
    : false;
  req.user.resumeUrl = undefined;
  req.user.resumeText = '';
  req.user.resumeFilename = '';
  req.user.resumeSize = 0;
  await req.user.save();
  if (!retainedByApplication) await removeFile(previousResumePath);
  await ResumeAnalysis.deleteOne({ user: req.user._id });
  res.json({ message: 'Resume and saved analysis removed.' });
}));
router.get('/resume-file/:candidateId?', protect, requireResumeStorage, wrap(async (req, res) => {
  const candidateId = req.params.candidateId || String(req.user._id);
  let resumeUrl;

  if (req.user.role === 'seeker') {
    if (candidateId !== String(req.user._id)) return res.status(403).json({ message: 'Not authorized' });
    if (req.query.applicationId) {
      const application = await Application.findOne({
        _id: req.query.applicationId,
        candidate: req.user._id
      }).select('resumeUrl');
      if (!application) return res.status(404).json({ message: 'Application not found.' });
      resumeUrl = application.resumeUrl;
    } else {
      resumeUrl = req.user.resumeUrl;
    }
  } else if (req.user.role === 'employer') {
    if (!req.params.candidateId) return res.status(400).json({ message: 'Candidate ID is required.' });
    const jobIds = await Job.find({ employer: req.user._id }).distinct('_id');
    const applicationFilter = {
      candidate: candidateId,
      job: { $in: jobIds }
    };
    if (req.query.applicationId) applicationFilter._id = req.query.applicationId;
    const application = await Application.findOne(applicationFilter)
      .sort({ createdAt: -1 })
      .select('resumeUrl');
    if (!application) return res.status(403).json({ message: 'Not authorized to view this resume.' });
    resumeUrl = application.resumeUrl;
  } else if (req.user.role === 'admin') {
    if (req.query.applicationId) {
      const application = await Application.findOne({
        _id: req.query.applicationId,
        candidate: candidateId
      }).select('resumeUrl');
      if (!application) return res.status(404).json({ message: 'Application not found.' });
      resumeUrl = application.resumeUrl;
    } else {
      const candidate = await User.findById(candidateId).select('resumeUrl');
      if (!candidate) return res.status(404).json({ message: 'Candidate not found.' });
      resumeUrl = candidate.resumeUrl;
    }
  } else {
    return res.status(403).json({ message: 'Not authorized' });
  }

  const filePath = storedResumePath(resumeUrl);
  if (!filePath || !fs.existsSync(filePath)) {
    return res.status(404).json({ message: 'Resume file not found. The candidate may need to upload it again.' });
  }

  res.set('Cache-Control', 'private, no-store');
  res.set('X-Content-Type-Options', 'nosniff');
  res.type(path.extname(filePath).toLowerCase() === '.pdf' ? 'application/pdf' : 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
  res.set('Content-Disposition', `attachment; filename="${path.basename(filePath)}"`);
  res.sendFile(filePath);
}));
export default router;
