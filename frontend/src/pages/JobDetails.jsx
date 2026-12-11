import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Bookmark, Briefcase, Flag, MapPin, ShieldCheck, Sparkles } from 'lucide-react';
import api from '../api';
import { useAuth } from '../context/AuthContext';

export default function JobDetails() {
  const { id } = useParams();
  const { user } = useAuth();
  const [job, setJob] = useState(null);
  const [message, setMessage] = useState('');
  const [match, setMatch] = useState('');
  const [saved, setSaved] = useState(false);
  const [hasApplied, setHasApplied] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api.get(`/jobs/${id}`)
      .then(response => setJob(response.data.job))
      .catch(() => setMessage('This job could not be found.'));
  }, [id]);

  useEffect(() => {
    if (user?.role !== 'seeker') return;
    Promise.all([api.get('/jobs/saved'), api.get('/applications/mine')])
      .then(([savedResponse, applicationsResponse]) => {
        setSaved(savedResponse.data.jobs.some(savedJob => savedJob._id === id));
        setHasApplied(applicationsResponse.data.applications.some(application => application.job?._id === id));
      })
      .catch(() => {});
  }, [id, user]);

  async function toggleSaved() {
    if (user?.role !== 'seeker') {
      setMessage('Sign in as a job seeker to save jobs.');
      return;
    }
    try {
      await api({ method: saved ? 'delete' : 'post', url: `/jobs/${id}/save` });
      setSaved(!saved);
      setMessage(saved ? 'Job removed from saved jobs.' : 'Job saved to your list.');
    } catch (error) {
      setMessage(error.response?.data?.message || 'Could not update saved jobs.');
    }
  }

  async function getMatch() {
    setMatch('Analysing your skills against this role…');
    try {
      const response = await api.post(`/ai/match/${id}`);
      setMatch(response.data.match);
    } catch (error) {
      setMatch(error.response?.data?.message || 'AI matching unavailable.');
    }
  }

  if (!job) return <div className="loading">{message || 'Loading role…'}</div>;
  const jobType = job.external && job.type === 'Not specified' ? 'Not provided' : job.type || 'Not provided';
  const salaryRange = (job.salaryMin || job.salaryMax)
    ? `${Number(job.salaryMin || 0).toLocaleString()}${job.salaryMax ? ` – ${Number(job.salaryMax).toLocaleString()}` : '+'}`
    : '';
  const compensation = job.salaryText
    || (salaryRange
      ? `${job.currency ? `${job.currency} ` : ''}${salaryRange}${job.currency ? '' : ' (currency not provided)'}`
      : 'Not provided');

  return (
    <section className="page-wrap detail-wrap">
      <Link to="/jobs" className="back-link"><ArrowLeft size={16} /> All opportunities</Link>
      <div className="detail-layout">
        <article className="detail-main">
          <div className="detail-company">
            <div className="company-avatar large">{job.company?.[0]}</div>
            <div>
              <span>{job.company || 'Not provided'} {job.verified && <ShieldCheck className="verified" size={15} />}</span>
              <small>{job.category || 'Opportunity'}</small>
            </div>
          </div>
          <h1>{job.title}</h1>
          <div className="detail-meta">
            <span><MapPin />{job.location || 'Not provided'}</span>
            <span><Briefcase />{jobType}</span>
            <span>{job.workplace || 'Not provided'}</span>
            <span>{job.experienceLevel || (job.external ? 'Not provided' : 'Not specified')}</span>
          </div>
          <div className="detail-tags">
            {job.skills?.length
              ? job.skills.map(skill => <span className="tag" key={skill}>{skill}</span>)
              : <span className="muted-copy">Skills: Not provided</span>}
          </div>
          {job.external && (
            <div className="notice" role="note">
              External listing · Source: {job.source || 'Not provided'}. Applying here records your application in TalentBridge only; it is not sent to the external employer.
            </div>
          )}
          <h3>About this opportunity</h3>
          <p className="long-copy">{job.description?.trim() || 'Not provided'}</p>
          <h3>Responsibilities</h3>
          {job.responsibilities?.length
            ? <ul className="requirements">{job.responsibilities.map((item, index) => <li key={`${index}-${item}`}>{item}</li>)}</ul>
            : <p className="long-copy">Not provided</p>}
          <h3>What you’ll bring</h3>
          {job.requirements?.length
            ? <ul className="requirements">{job.requirements.map((item, index) => <li key={`${index}-${item}`}>{item}</li>)}</ul>
            : <p className="long-copy">Not provided</p>}
          <p className="salary">Compensation: {compensation}</p>
          {message && <div className="notice" role="status">{message}</div>}
        </article>
        <aside className="apply-card">
          <div className="eyebrow dark">YOUR NEXT STEP</div>
          <h3>Does this feel like your kind of role?</h3>
          <p>{job.external
            ? `This listing is from ${job.source || 'an external source'}. TalentBridge can track your application, but cannot send it to the employer.`
            : 'Review your profile and application before sending it to the employer.'}</p>
          {user?.role === 'seeker' ? <>
            {job.status !== 'active'
              ? <div className="notice" role="status">This listing is no longer accepting applications.</div>
              : hasApplied
              ? <Link className="btn btn-outline full" to="/applications">Already applied · Track it</Link>
              : <Link className="btn btn-primary full" to={`/jobs/${id}/apply`}>Apply now</Link>}
            <button type="button" className="btn btn-outline full" onClick={toggleSaved}>
              <Bookmark size={16} fill={saved ? 'currentColor' : 'none'} />
              {saved ? 'Saved job' : 'Save job'}
            </button>
            <button type="button" className="btn btn-outline full" onClick={getMatch}><Sparkles size={16} /> Check my skill match</button>
            {match && <div className="ai-result">{match}</div>}
          </> : job.status !== 'active'
            ? <div className="notice" role="status">This listing is no longer accepting applications.</div>
            : <Link className="btn btn-primary full" to="/login">Sign in to apply</Link>}
          <button type="button" className="report-link" onClick={async () => {
            if (!user) {
              setMessage('Sign in to report a listing.');
              return;
            }
            const reason = prompt('Why are you reporting this job?');
            if (!reason?.trim()) return;
            try {
              await api.post('/reports', { jobId: id, reason });
              setMessage('Thank you. Your report has been sent for review.');
            } catch {
              setMessage('Could not submit report.');
            }
          }}><Flag size={14} /> Report this listing</button>
        </aside>
      </div>
    </section>
  );
}
