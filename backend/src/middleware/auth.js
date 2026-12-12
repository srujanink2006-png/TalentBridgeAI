import jwt from 'jsonwebtoken';
import { User } from '../models/index.js';
export async function protect(req, res, next) {
  try {
    const token = req.headers.authorization?.startsWith('Bearer ') ? req.headers.authorization.slice(7) : null;
    if (!token) return res.status(401).json({ message: 'Authentication required' });
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    req.user = await User.findById(payload.id);
    if (!req.user) return res.status(401).json({ message: 'Account not found' });
    if (req.user.isActive === false) return res.status(403).json({ message: 'This account is inactive' });
    next();
  } catch { return res.status(401).json({ message: 'Invalid or expired token' }); }
}
export const allow = (...roles) => (req, res, next) =>
  roles.includes(req.user.role) ? next() : res.status(403).json({ message: 'Insufficient permissions' });
