import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowUpRight, Briefcase, CalendarClock, Plus, Search, Users } from 'lucide-react';
import api, { downloadResume } from '../api';

const recruiterStatuses = [
  ['under_review', 'Under review'],
  ['shortlisted', 'Shortlisted'],
  ['interview_scheduled', 'Interview scheduled'],
  ['selected', 'Selected'],
  ['rejected', 'Rejected']
];

function normalizedStatus(status) {
  return ({
    submitted: 'applied',
    reviewing: 'under_review',
    interview: 'interview_scheduled',
    offered: 'selected'
  })[status] || status;
}

function toLocalDateTime(value) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

export function Employer() {
  const [jobs, setJobs] = useState([]);
  const [apps, setApps] = useState({});
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      try {
        const response = await api.get('/jobs/mine');
        setJobs(response.data.jobs);
        const pairs = await Promise.all(response.data.jobs.map(async job => {
          const result = await api.get(`/applications/job/${job._id}`);
          return [job._id, result.data.applications];
        }));
        setApps(Object.fromEntries(pairs));
      } catch (requestError) {
        setError(requestError.response?.data?.message || 'Could not load your recruiter dashboard.');
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  async function changeJobStatus(jobId, status) {
    setError('');
    setNotice('');
    try {
      const response = await api.put(`/jobs/${jobId}`, { status });
      setJobs(current => current.map(job => job._id === jobId ? response.data.job : job));
      setNotice('Job status updated.');
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Could not update this job.');
    }
  }

  return (
    <section className="page-wrap">
      <div className="welcome-row">
        <div><div className="eyebrow dark">EMPLOYER STUDIO</div><h1>Build your <em>next team.</em></h1><p>Find people with the skills, perspective and potential to move your work forward.</p></div>
        <Link className="btn btn-primary" to="/post-job"><Plus /> Post a role</Link>
      </div>
      {error && <div className="alert" role="alert">{error}</div>}
      {notice && <div className="notice" role="status">{notice}</div>}
      <div className="stats-grid">
        <div className="stat-card"><span className="stat-icon"><Briefcase /></span><b>{jobs.length}</b><small>Roles posted</small></div>
        <div className="stat-card"><span className="stat-icon mint"><Users /></span><b>{Object.values(apps).flat().length}</b><small>Applications received</small></div>
        <div className="stat-card"><span className="stat-icon lavender">✓</span><b>{jobs.filter(job => job.status === 'active').length}</b><small>Active opportunities</small></div>
      </div>
      <div className="panel">
        <div className="panel-head"><div><div className="eyebrow dark">YOUR OPEN ROLES</div><h2>Recruitment pipeline</h2></div></div>
        {loading ? <div className="loading">Loading your roles…</div> : jobs.length ? jobs.map(job => (
          <div className="employer-job" key={job._id}>
            <div className="company-avatar">{job.company?.[0]}</div>
            <div className="application-info"><b>{job.title}</b><small>{job.location} · {job.type}</small></div>
            <span className="count-pill">{apps[job._id]?.length || 0} applicants</span>
            <label className="job-status-control" aria-label={`Manage status for ${job.title}`}>
              <span className="visually-hidden">Job status</span>
              <select value={job.status} onChange={event => changeJobStatus(job._id, event.target.value)}>
                {['active', 'paused', 'closed'].map(status => <option value={status} key={status}>{status}</option>)}
              </select>
            </label>
            <Link className="round-link" to={`/employer/job/${job._id}`} aria-label={`View applicants for ${job.title}`}><ArrowUpRight /></Link>
          </div>
        )) : (
          <div className="empty-state"><Briefcase /><b>Your next great hire starts here</b><span>Publish your first opportunity to meet candidates.</span><Link className="btn btn-primary" to="/post-job">Post your first job</Link></div>
        )}
      </div>
    </section>
  );
}

export function PostJob() {
  const [form, setForm] = useState({
    title: '', description: '', company: '', location: 'Remote', type: 'Full-time',
    workplace: 'Remote', skills: '', preferredSkills: '', requirements: '', responsibilities: '',
    experienceLevel: 'Entry level', salaryMin: '', salaryMax: ''
  });
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  function change(event) {
    setForm(current => ({ ...current, [event.target.name]: event.target.value }));
  }

  async function submit(event) {
    event.preventDefault();
    setError('');
    setMessage('');
    setBusy(true);
    try {
      const requiredSkills = form.skills.split(',').map(skill => skill.trim()).filter(Boolean);
      await api.post('/jobs', {
        ...form,
        skills: requiredSkills,
        requiredSkills,
        preferredSkills: form.preferredSkills.split(',').map(skill => skill.trim()).filter(Boolean),
        requirements: form.requirements.split('\n').map(item => item.trim()).filter(Boolean),
        responsibilities: form.responsibilities.split('\n').map(item => item.trim()).filter(Boolean),
        salaryMin: Number(form.salaryMin) || undefined,
        salaryMax: Number(form.salaryMax) || undefined
      });
      setMessage('Job published successfully.');
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Could not publish job.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="page-wrap narrow">
      <div className="page-heading"><div className="eyebrow dark">EMPLOYER STUDIO</div><h1>Make room for <em>great talent.</em></h1><p>Write a clear, inclusive description. Focus on the work and skills that matter.</p></div>
      <form className="panel form-panel" onSubmit={submit}>
        <label>Job title<input name="title" value={form.title} onChange={change} required minLength="3" maxLength="160" placeholder="e.g. Junior Product Designer" /></label>
        <label>Company name<input name="company" value={form.company} onChange={change} required placeholder="Your company" /></label>
        <label>Job description<textarea name="description" value={form.description} onChange={change} rows="6" required minLength="20" maxLength="20000" placeholder="Describe the role, impact and team…" /></label>
        <label>Responsibilities (one per line)<textarea name="responsibilities" value={form.responsibilities} onChange={change} rows="4" placeholder="What the person will own and deliver…" /></label>
        <label>Required skills (comma separated)<input name="skills" value={form.skills} onChange={change} placeholder="React, communication, Figma" /></label>
        <label>Preferred skills (comma separated)<input name="preferredSkills" value={form.preferredSkills} onChange={change} placeholder="Additional helpful skills" /></label>
        <label>Requirements (one per line)<textarea name="requirements" value={form.requirements} onChange={change} rows="4" placeholder="What candidates should bring…" /></label>
        <div className="form-grid">
          <label>Location<input name="location" value={form.location} onChange={change} /></label>
          <label>Job type<select name="type" value={form.type} onChange={change}>{['Full-time', 'Part-time', 'Contract', 'Internship', 'Temporary'].map(value => <option key={value}>{value}</option>)}</select></label>
          <label>Workplace<select name="workplace" value={form.workplace} onChange={change}>{['Remote', 'Hybrid', 'On-site'].map(value => <option key={value}>{value}</option>)}</select></label>
          <label>Experience level<select name="experienceLevel" value={form.experienceLevel} onChange={change}>{['Entry level', 'Mid level', 'Senior', 'No experience required'].map(value => <option key={value}>{value}</option>)}</select></label>
          <label>Salary minimum<input type="number" min="0" name="salaryMin" value={form.salaryMin} onChange={change} /></label>
          <label>Salary maximum<input type="number" min="0" name="salaryMax" value={form.salaryMax} onChange={change} /></label>
        </div>
        {error && <div className="alert" role="alert">{error}</div>}
        {message && <div className="notice" role="status">{message}</div>}
        <button className="btn btn-primary full" disabled={busy}>{busy ? 'Publishing…' : 'Publish opportunity'} <ArrowUpRight size={17} /></button>
      </form>
    </section>
  );
}

export function Applicants() {
  const { id } = useParams();
  const [apps, setApps] = useState([]);
  const [drafts, setDrafts] = useState({});
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [savedMessage, setSavedMessage] = useState('');
  const [busyId, setBusyId] = useState('');

  useEffect(() => {
    api.get(`/applications/job/${id}`)
      .then(response => {
        const applications = response.data.applications;
        setApps(applications);
        setDrafts(Object.fromEntries(applications.map(application => [application._id, {
          status: normalizedStatus(application.status),
          recruiterNotes: application.recruiterNotes || '',
          candidateMessage: '',
          interviewDate: toLocalDateTime(application.interview?.scheduledAt),
          interviewInstructions: application.interview?.instructions || ''
        }])));
      })
      .catch(requestError => setError(requestError.response?.data?.message || 'Could not load applications for this role.'))
      .finally(() => setLoading(false));
  }, [id]);

  function updateDraft(applicationId, field, value) {
    setDrafts(current => ({ ...current, [applicationId]: { ...current[applicationId], [field]: value } }));
  }

  async function saveUpdate(application) {
    const draft = drafts[application._id];
    setError('');
    setSavedMessage('');
    setBusyId(application._id);
    try {
      const update = {
        recruiterNotes: draft.recruiterNotes,
        candidateMessage: draft.candidateMessage,
        interview: {
          scheduledAt: draft.interviewDate ? new Date(draft.interviewDate).toISOString() : null,
          instructions: draft.interviewInstructions
        }
      };
      if (recruiterStatuses.some(([value]) => value === draft.status)) update.status = draft.status;
      const response = await api.patch(`/applications/${application._id}/status`, update);
      setApps(current => current.map(item => item._id === application._id ? response.data.application : item));
      setDrafts(current => ({
        ...current,
        [application._id]: { ...current[application._id], candidateMessage: '' }
      }));
      setSavedMessage(`Application for ${application.candidate?.name || 'candidate'} updated.`);
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Could not update this application.');
    } finally {
      setBusyId('');
    }
  }

  const filteredApps = useMemo(() => apps.filter(application => [
    application.candidate?.name,
    application.candidate?.email,
    application.profileSnapshot?.name,
    application.profileSnapshot?.email,
    application._id,
    application.candidate?.headline
  ].join(' ').toLowerCase().includes(query.trim().toLowerCase())), [apps, query]);

  return (
    <section className="page-wrap">
      <div className="page-heading"><div className="eyebrow dark">CANDIDATE PIPELINE</div><h1>Meet your <em>applicants.</em></h1><p>Review candidate profiles, manage progress, and send interview details.</p></div>
      <label className="application-filters"><span className="search-field"><Search size={17} /><input value={query} onChange={event => setQuery(event.target.value)} placeholder="Search candidates by name, email or ID" /></span></label>
      {error && <div className="alert" role="alert">{error}</div>}
      {savedMessage && <div className="notice" role="status">{savedMessage}</div>}
      {loading ? <div className="loading">Loading applicants…</div> : filteredApps.length ? (
        <div className="recruiter-applications">
          {filteredApps.map(application => {
            const draft = drafts[application._id] || {};
            const profile = application.profileSnapshot || application.candidate || {};
            const candidateName = profile.name || application.candidate?.name || 'Candidate';
            const resumeUrl = application.resumeUrl || application.candidate?.resumeUrl;
            return (
              <article className="panel recruiter-application" key={application._id}>
                <div className="application-card-heading">
                  <div className="application-candidate-heading">
                    <div className="company-avatar">{candidateName[0]}</div>
                    <div><h2>{candidateName}</h2><p>{application.candidate?.headline || profile.email || application.candidate?.email}</p></div>
                  </div>
                  <span className={`status status-${application.status}`}>{application.status?.replace(/_/g, ' ')}</span>
                </div>
                <div className="application-card-meta">
                  <span>Application ID <b>{application._id}</b></span>
                  <span>Applied <b>{new Date(application.createdAt).toLocaleString()}</b></span>
                  <span>Updated <b>{new Date(application.updatedAt).toLocaleString()}</b></span>
                </div>
                <dl className="application-profile-details recruiter-profile-details">
                  <div><dt>Email</dt><dd>{profile.email || application.candidate?.email || '—'}</dd></div>
                  <div><dt>Phone</dt><dd>{profile.phone || application.candidate?.phone || '—'}</dd></div>
                  <div><dt>Location</dt><dd>{profile.location || application.candidate?.location || '—'}</dd></div>
                  <div><dt>Education</dt><dd>{profile.education || application.candidate?.education || '—'}</dd></div>
                  <div><dt>Experience</dt><dd>{profile.experience || application.candidate?.experience || '—'}</dd></div>
                  <div><dt>Skills</dt><dd>{profile.skills?.join(', ') || application.candidate?.skills?.join(', ') || '—'}</dd></div>
                </dl>
                {resumeUrl && (
                  <button
                    className="text-link"
                    type="button"
                    onClick={async () => {
                      setError('');
                      try {
                        await downloadResume({
                          candidateId: String(application.candidate?._id),
                          applicationId: application._id
                        });
                      } catch {
                        setError('Could not securely download this applicant resume.');
                      }
                    }}
                  >
                    Download resume
                  </button>
                )}
                {application.coverLetter && <div className="application-review-block"><small>Cover letter</small><p>{application.coverLetter}</p></div>}
                <div className="recruiter-update-grid">
                  <label>Application status
                    <select value={draft.status || 'applied'} onChange={event => updateDraft(application._id, 'status', event.target.value)}>
                      <option value="applied">Applied</option>
                      {recruiterStatuses.map(([value, label]) => <option value={value} key={value}>{label}</option>)}
                      <option value="withdrawn" disabled>Withdrawn</option>
                    </select>
                  </label>
                  <label>Interview date and time
                    <input type="datetime-local" value={draft.interviewDate || ''} onChange={event => updateDraft(application._id, 'interviewDate', event.target.value)} />
                  </label>
                  <label className="recruiter-full-field">Interview instructions
                    <textarea rows="3" maxLength="2000" value={draft.interviewInstructions || ''} onChange={event => updateDraft(application._id, 'interviewInstructions', event.target.value)} placeholder="Meeting link, format, preparation…" />
                  </label>
                  <label className="recruiter-full-field">Private recruiter notes
                    <textarea rows="3" maxLength="4000" value={draft.recruiterNotes || ''} onChange={event => updateDraft(application._id, 'recruiterNotes', event.target.value)} placeholder="Internal notes for your hiring team…" />
                  </label>
                  <label className="recruiter-full-field">Message to candidate
                    <textarea rows="2" maxLength="1000" value={draft.candidateMessage || ''} onChange={event => updateDraft(application._id, 'candidateMessage', event.target.value)} placeholder="Optional update included in their notification…" />
                  </label>
                </div>
                <button className="btn btn-primary btn-small" disabled={busyId === application._id} onClick={() => saveUpdate(application)}>
                  {busyId === application._id ? 'Saving…' : 'Save update and notify candidate'}
                </button>
              </article>
            );
          })}
        </div>
      ) : <div className="panel empty-state"><Users /><b>{apps.length ? 'No applicants match' : 'No applications yet'}</b><span>{apps.length ? 'Try another search.' : 'Applications for this job will appear here.'}</span></div>}
    </section>
  );
}
