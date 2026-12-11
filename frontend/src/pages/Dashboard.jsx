import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, Briefcase, Clock, FileText, Lightbulb, Sparkles, UploadCloud } from 'lucide-react';
import api from '../api';
import { useAuth } from '../context/AuthContext';
import JobCard from '../components/JobCard';

export default function Dashboard() {
  const { user } = useAuth();
  const [apps, setApps] = useState([]);
  const [jobs, setJobs] = useState([]);
  const [profile, setProfile] = useState(null);
  const [analysis, setAnalysis] = useState('');
  const [analysisMode, setAnalysisMode] = useState('');
  const [analysisUpdatedAt, setAnalysisUpdatedAt] = useState('');
  const [analysisError, setAnalysisError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api.get('/applications/mine').then(response => setApps(response.data.applications)).catch(() => {});
    api.get('/jobs').then(response => setJobs(response.data.jobs.slice(0, 2))).catch(() => {});
    api.get('/profile').then(response => setProfile(response.data.profile)).catch(() => {});
    api.get('/ai/resume-analysis').then(response => {
      if (response.data.analysis) {
        setAnalysis(response.data.analysis);
        setAnalysisMode(response.data.mode || 'built-in');
        setAnalysisUpdatedAt(response.data.updatedAt || '');
      }
    }).catch(error => {
      setAnalysisError(error.response?.data?.message || 'Could not load the saved resume review.');
    });
  }, []);

  async function upload(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    const formData = new FormData();
    formData.append('resume', file);
    setAnalysis('');
    setAnalysisMode('');
    setAnalysisUpdatedAt('');
    setAnalysisError('');
    try {
      await api.post('/profile/resume', formData);
      setAnalysis('Resume uploaded. Run a review to create a report for this version.');
    } catch (error) {
      setAnalysisError(error.response?.data?.message || 'Resume upload failed.');
    }
  }

  async function analyze() {
    setBusy(true);
    setAnalysis('');
    setAnalysisMode('');
    setAnalysisUpdatedAt('');
    setAnalysisError('');
    try {
      const response = await api.post('/ai/analyze-resume');
      setAnalysis(response.data.analysis);
      setAnalysisMode(response.data.mode || 'openai');
      setAnalysisUpdatedAt(response.data.updatedAt || '');
    } catch (error) {
      setAnalysisError(error.response?.data?.message || 'Resume analysis failed.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="page-wrap">
      <div className="welcome-row">
        <div>
          <div className="eyebrow dark">YOUR CAREER SPACE</div>
          <h1>Good to see you, <em>{user.name.split(' ')[0]}.</em></h1>
          <p>Your next opportunity can start with one small step.</p>
        </div>
        <div className="welcome-actions">
          <Link className="btn btn-outline" to="/resume-analyzer"><Sparkles size={16} /> AI Resume Analyzer</Link>
          <Link className="btn btn-outline" to="/applications">My applications <ArrowUpRight size={17} /></Link>
          <Link className="btn btn-primary" to="/jobs">Explore jobs <ArrowUpRight size={17} /></Link>
        </div>
      </div>

      <div className="stats-grid">
        <div className="stat-card"><span className="stat-icon"><Briefcase /></span><b>{apps.length}</b><small>Applications sent</small></div>
        <div className="stat-card"><span className="stat-icon mint"><Clock /></span><b>{apps.filter(app => ['reviewing', 'under_review', 'shortlisted', 'interview', 'interview_scheduled'].includes(app.status)).length}</b><small>In progress</small></div>
        <div className="stat-card"><span className="stat-icon lavender"><FileText /></span><b>{profile?.resumeUrl ? 'Ready' : 'Add'}</b><small>Resume status</small></div>
      </div>

      <div className="dashboard-columns">
        <div className="panel">
          <div className="panel-head">
            <div><div className="eyebrow dark">APPLICATION TRACKER</div><h2>Your recent activity</h2></div>
            <span className="count-pill">{apps.length}</span>
          </div>
          {apps.length ? apps.slice(0, 5).map(application => (
            <Link className="application-row dashboard-application-row" key={application._id} to={`/applications/${application._id}`}>
              <div className="company-avatar">{application.job?.company?.[0] || 'J'}</div>
              <div className="application-info"><b>{application.job?.title || 'Role removed'}</b><small>{application.job?.company}</small></div>
              <span className={`status status-${application.status}`}>{application.status}</span>
            </Link>
          )) : <div className="empty-inline">No applications yet. <Link to="/jobs">Explore open roles</Link>.</div>}
        </div>

        <div className="panel ai-panel">
          <div className="ai-orb"><Sparkles size={23} /></div>
          <div className="eyebrow">YOUR CAREER TOOLKIT</div>
          <h2>Make your skills<br />shine brighter.</h2>
          <p>Upload a resume for a built-in text review. OpenAI review is optional; the latest report is saved to your account.</p>
          <label className="upload-zone">
            <UploadCloud size={21} />
            <span>Upload resume PDF or DOCX</span>
            <input type="file" accept=".pdf,.doc,.docx" onChange={upload} />
          </label>
          <button className="btn btn-light full" onClick={analyze} disabled={busy}>
            {busy ? 'Reviewing…' : 'Review my resume'} <Sparkles size={16} />
          </button>
          {analysisError && <div className="career-ai-error" role="alert">{analysisError}</div>}
          {analysisMode && (
            <div className="career-ai-mode">
              {analysisMode === 'built-in'
                ? 'Built-in text review · no external AI used'
                : 'OpenAI review'}
              {analysisUpdatedAt && <> · Saved to MongoDB <time dateTime={analysisUpdatedAt}>({new Date(analysisUpdatedAt).toLocaleString()})</time></>}
            </div>
          )}
          {analysis && <div className="ai-result" aria-live="polite">{analysis}</div>}
        </div>
      </div>

      <div className="section-heading compact">
        <div><div className="eyebrow dark">CURATED FOR DISCOVERY</div><h2>Opportunities to explore</h2></div>
        <Link to="/jobs" className="text-link">See all <ArrowUpRight size={16} /></Link>
      </div>
      <div className="job-grid">{jobs.map(job => <JobCard key={job._id} job={job} />)}</div>
      <div className="career-banner">
        <Lightbulb />
        <div><b>Not sure what your next step should be?</b><span>Ask your career guide for a practical learning path.</span></div>
        <Link to="/career" className="btn btn-outline">Get guidance</Link>
      </div>
    </section>
  );
}
