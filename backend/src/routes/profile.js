import { Router } from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import pdf from 'pdf-parse/lib/pdf-parse.js';
import mammoth from 'mammoth';
import { User } from '../models/index.js';
import { protect } from '../middleware/auth.js';
import { wrap } from '../utils/async.js';
const router = Router();
const dir = fileURLToPath(new URL('../../uploads/', import.meta.url));
fs.mkdirSync(dir, { recursive: true });
const storage = multer.diskStorage({ destination: dir, filename: (req, file, cb) => cb(null, `${req.user._id}-${Date.now()}${path.extname(file.originalname).toLowerCase()}`) });
const upload = multer({ storage, limits: { fileSize: (Number(process.env.MAX_FILE_SIZE_MB) || 5) * 1024 * 1024 }, fileFilter: (req, file, cb) => {
  const ext = path.extname(file.originalname).toLowerCase();
  const allowedMimeTypes = new Set([
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/msword'
  ]);
  if (!['.pdf','.docx','.doc'].includes(ext) || !allowedMimeTypes.has(file.mimetype)) {
    return cb(Object.assign(new Error('Only PDF, DOCX or DOC resume files are allowed'), { status: 400 }));
  }
  cb(null, true);
}});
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
router.post('/resume', protect, upload.single('resume'), wrap(async (req, res) => {
  if (!req.file) return res.status(400).json({ message: 'Upload a PDF, DOCX or DOC resume' });
  let text = '';
  try {
    if (req.file.mimetype === 'application/pdf' || req.file.originalname.toLowerCase().endsWith('.pdf')) {
      const data = await pdf(fs.readFileSync(req.file.path)); text = data.text;
    } else if (req.file.originalname.toLowerCase().endsWith('.docx')) {
      const data = await mammoth.extractRawText({ path: req.file.path }); text = data.value;
    }
  } catch (e) { console.warn('Resume text extraction:', e.message); }
  req.user.resumeUrl = `/uploads/${path.basename(req.file.path)}`;
  req.user.resumeText = text.slice(0, 30000);
  await req.user.save();
  res.json({ resumeUrl: req.user.resumeUrl, extractedCharacters: text.length, message: 'Resume uploaded' });
}));
export default router;
