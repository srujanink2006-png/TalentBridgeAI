import { Router } from 'express';
import { Notification } from '../models/index.js';
import { protect } from '../middleware/auth.js';
import { wrap } from '../utils/async.js';
const router = Router();
router.get('/', protect, wrap(async (req, res) => res.json({ notifications: await Notification.find({ user: req.user._id }).sort({ createdAt: -1 }).limit(30) })));
router.patch('/:id/read', protect, wrap(async (req, res) => {
  const n = await Notification.findOneAndUpdate({ _id: req.params.id, user: req.user._id }, { read: true }, { new: true });
  res.json({ notification: n });
}));
export default router;
