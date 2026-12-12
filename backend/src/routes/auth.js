import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { body, validationResult } from 'express-validator';
import { User } from '../models/index.js';
import { protect } from '../middleware/auth.js';
import { wrap } from '../utils/async.js';
const router = Router();
const issue = user => jwt.sign({ id: user._id, role: user.role }, process.env.JWT_SECRET, { expiresIn: '7d' });
router.post('/register', [
  body('name').trim().isLength({ min: 2, max: 80 }),
  body('email').isEmail().normalizeEmail(),
  body('password').isLength({ min: 8 }),
  body('role').optional().isIn(['seeker', 'employer'])
], wrap(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ message: 'Please check your details', errors: errors.array() });
  const { name, email, password, role = 'seeker', companyName } = req.body;
  if (await User.findOne({ email })) return res.status(409).json({ message: 'Email already registered' });
  const user = await User.create({ name, email, password: await bcrypt.hash(password, 12), role, companyName });
  res.status(201).json({ token: issue(user), user: { id: user._id, name, email, role } });
}));
router.post('/login', wrap(async (req, res) => {
  const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  if (!email || typeof req.body.password !== 'string') {
    return res.status(400).json({ message: 'Email and password are required' });
  }
  const user = await User.findOne({ email }).select('+password');
  if (!user || user.role === 'admin' || user.isActive === false || !(await bcrypt.compare(req.body.password || '', user.password)))
    return res.status(401).json({ message: 'Invalid email or password' });
  user.lastLogin = new Date();
  await user.save();
  res.json({ token: issue(user), user: { id: user._id, name: user.name, email: user.email, role: user.role } });
}));
router.post('/admin/login', wrap(async (req, res) => {
  const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  if (!email || typeof req.body.password !== 'string') {
    return res.status(400).json({ message: 'Email and password are required' });
  }
  const user = await User.findOne({ email, role: 'admin' }).select('+password');
  if (!user || user.isActive !== true || !(await bcrypt.compare(req.body.password, user.password))) {
    return res.status(401).json({ message: 'Invalid admin email or password' });
  }
  user.lastLogin = new Date();
  await user.save();
  res.json({ token: issue(user), user: { id: user._id, name: user.name, email: user.email, role: user.role } });
}));
router.get('/me', protect, wrap(async (req, res) => res.json({ user: req.user })));
export default router;
