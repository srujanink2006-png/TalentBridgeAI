import mongoose from 'mongoose';

const userSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  password: { type: String, required: true, select: false },
  role: { type: String, enum: ['seeker', 'employer', 'admin'], default: 'seeker' },
  avatar: String, headline: String, location: String, phone: String,
  skills: [String], experience: String, education: String,
  companyName: String, companyWebsite: String, companyVerified: { type: Boolean, default: false },
  resumeUrl: String, resumeText: String,
  createdAt: { type: Date, default: Date.now }
}, { timestamps: true });

const jobSchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true },
  company: { type: String, required: true },
  employer: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  description: { type: String, required: true },
  requirements: [String], skills: [String],
  location: { type: String, default: 'Remote' },
  type: { type: String, enum: ['Full-time', 'Part-time', 'Contract', 'Internship', 'Temporary'], default: 'Full-time' },
  workplace: { type: String, enum: ['Remote', 'Hybrid', 'On-site'], default: 'Hybrid' },
  salaryMin: Number, salaryMax: Number, currency: { type: String, default: 'USD' },
  category: String, experienceLevel: { type: String, default: 'Entry level' },
  status: { type: String, enum: ['active', 'paused', 'closed'], default: 'active' },
  verified: { type: Boolean, default: false }, featured: { type: Boolean, default: false },
  applicationDeadline: Date
}, { timestamps: true });

const applicationSchema = new mongoose.Schema({
  job: { type: mongoose.Schema.Types.ObjectId, ref: 'Job', required: true },
  candidate: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  coverLetter: String,
  status: { type: String, enum: ['submitted', 'reviewing', 'shortlisted', 'interview', 'offered', 'rejected'], default: 'submitted' },
  matchScore: Number, notes: String
}, { timestamps: true });
applicationSchema.index({ job: 1, candidate: 1 }, { unique: true });

const notificationSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  title: String, message: String, read: { type: Boolean, default: false },
  link: String
}, { timestamps: true });

const resumeAnalysisSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
  resumeHash: { type: String, required: true },
  result: { type: String, required: true },
  mode: { type: String, enum: ['openai', 'built-in'], required: true }
}, { timestamps: true });

const reportSchema = new mongoose.Schema({
  reporter: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  job: { type: mongoose.Schema.Types.ObjectId, ref: 'Job' },
  reason: { type: String, required: true },
  details: String, status: { type: String, enum: ['open', 'reviewed', 'resolved'], default: 'open' }
}, { timestamps: true });

export const User = mongoose.model('User', userSchema);
export const Job = mongoose.model('Job', jobSchema);
export const Application = mongoose.model('Application', applicationSchema);
export const Notification = mongoose.model('Notification', notificationSchema);
export const ResumeAnalysis = mongoose.model('ResumeAnalysis', resumeAnalysisSchema);
export const Report = mongoose.model('Report', reportSchema);
