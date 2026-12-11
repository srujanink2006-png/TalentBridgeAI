import { Router } from 'express';
import { createHash } from 'node:crypto';
import OpenAI from 'openai';
import { protect, allow } from '../middleware/auth.js';
import { Job, ResumeAnalysis } from '../models/index.js';
import { buildCareerAdvice, buildInterviewPractice } from '../services/careerGuidance.js';
import { buildResumeReview } from '../services/resumeReview.js';
import { wrap } from '../utils/async.js';
const router = Router();
const hasOpenAIKey = () => typeof process.env.OPENAI_API_KEY === 'string' && Boolean(process.env.OPENAI_API_KEY.trim());
const client = () => {
  if (!hasOpenAIKey()) { const e = new Error('AI is not configured. Add OPENAI_API_KEY to backend/.env'); e.status = 503; throw e; }
  return new OpenAI({ apiKey: process.env.OPENAI_API_KEY.trim() });
};
async function ask(system, prompt) {
  const response = await client().chat.completions.create({
    model: process.env.OPENAI_MODEL || 'gpt-4.1-mini',
    messages: [{ role: 'system', content: system }, { role: 'user', content: prompt }],
    temperature: 0.3
  });
  return response.choices[0]?.message?.content || '';
}
function resumeHash(text) {
  return createHash('sha256').update(text.trim()).digest('hex');
}
router.get('/resume-analysis', protect, allow('seeker'), wrap(async (req, res) => {
  const text = typeof req.user.resumeText === 'string' ? req.user.resumeText : '';
  if (text.length < 80) return res.json({ analysis: null, mode: null, updatedAt: null });
  const saved = await ResumeAnalysis.findOne({ user: req.user._id });
  if (!saved || saved.resumeHash !== resumeHash(text)) {
    return res.json({ analysis: null, mode: null, updatedAt: null });
  }
  res.json({ analysis: saved.result, mode: saved.mode, updatedAt: saved.updatedAt });
}));
router.post('/analyze-resume', protect, allow('seeker'), wrap(async (req, res) => {
  const savedResumeText = typeof req.user.resumeText === 'string' ? req.user.resumeText : '';
  const providedResumeText = typeof req.body?.resumeText === 'string' ? req.body.resumeText : '';
  const text = (savedResumeText || providedResumeText).trim().slice(0, 30_000);
  if (text.length < 80) return res.status(400).json({ message: 'Upload a readable resume first, or provide resumeText (at least 80 characters).' });

  const mode = hasOpenAIKey() ? 'openai' : 'built-in';
  const result = mode === 'openai'
    ? await ask('You are a fair career coach. Analyze only job-relevant skills and experience. Do not infer protected traits. Return concise JSON with keys: summary, skills (array), strengths (array), improvements (array), suggestedRoles (array), learningPlan (array). This is guidance, not a hiring decision.', text.slice(0, 12000))
    : buildResumeReview(text);
  const saved = await ResumeAnalysis.findOneAndUpdate(
    { user: req.user._id },
    { $set: { resumeHash: resumeHash(text), result, mode } },
    { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true }
  );
  res.json({ analysis: saved.result, mode: saved.mode, updatedAt: saved.updatedAt });
}));
router.post('/match/:jobId', protect, allow('seeker'), wrap(async (req, res) => {
  const job = await Job.findById(req.params.jobId);
  if (!job) return res.status(404).json({ message: 'Job not found' });
  const candidate = [req.user.headline, req.user.skills?.join(', '), req.user.experience, req.user.education, req.user.resumeText].filter(Boolean).join('\n').slice(0, 10000);
  if (!candidate) return res.status(400).json({ message: 'Add profile skills or upload a resume first.' });
  const result = await ask('You are a transparent career matching assistant. Compare only relevant skills, qualifications and experience. Never use protected traits. Return JSON with fitScore integer 0-100, matchedSkills array, missingSkills array, explanation string, nextSteps array. Score is advisory, never a rejection decision.', JSON.stringify({ candidate, job: { title: job.title, description: job.description, skills: job.skills, requirements: job.requirements, experienceLevel: job.experienceLevel } }));
  res.json({ match: result });
}));
router.post('/interview', protect, allow('seeker'), wrap(async (req, res) => {
  const role = typeof req.body.role === 'string' ? req.body.role.trim().slice(0, 120) : '';
  const level = typeof req.body.level === 'string' ? req.body.level.trim().slice(0, 60) : 'Entry level';
  if (!role) return res.status(400).json({ message: 'Provide a target role' });
  if (hasOpenAIKey()) {
    const result = await ask('You are an inclusive interview coach. Create practical interview practice, not hiring decisions. Return 8 questions with a short note on what a strong answer should cover.', `Target role: ${role}\nExperience level: ${level || 'Entry level'}`);
    return res.json({ questions: result, mode: 'openai' });
  }
  res.json({ questions: buildInterviewPractice(role, level), mode: 'built-in' });
}));
router.post('/career-advice', protect, wrap(async (req, res) => {
  const goal = typeof req.body.goal === 'string' ? req.body.goal.trim().slice(0, 240) : '';
  const context = typeof req.body.context === 'string' ? req.body.context.trim().slice(0, 1000) : '';
  if (!goal) return res.status(400).json({ message: 'Provide a career goal' });
  if (hasOpenAIKey()) {
    const result = await ask('You are a supportive, practical career advisor. Provide accessible, low-cost learning suggestions. Do not promise employment.', `Career goal: ${goal}\nSkills: ${(req.user.skills || []).join(', ')}\nContext: ${context}`);
    return res.json({ advice: result, mode: 'openai' });
  }
  res.json({
    advice: buildCareerAdvice({ goal, context, skills: req.user.skills }),
    mode: 'built-in'
  });
}));
export default router;
