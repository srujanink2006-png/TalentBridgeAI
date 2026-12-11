import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, CheckCircle2, UploadCloud } from 'lucide-react';
import api from '../api';
import { useAuth } from '../context/AuthContext';

const profileFields = [
  ['name', 'Full name'],
  ['email', 'Email address'],
  ['phone', 'Phone'],
  ['location', 'Location'],
  ['education', 'Education'],
  ['experience', 'Experience']
];

export default function ApplicationForm() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [job, setJob] = useState(null);
  const [profile, setProfile] = useState(null);
  const [coverLetter, setCoverLetter] = useState('');
  const [resumeUrl, setResumeUrl] = useState('');
  const [step, setStep] = useState('form');
  const [applicationId, setApplicationId] = useState('');
  const [trackingOnly, setTrackingOnly] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    Promise.all([api.get(`/jobs/${id}`), api.get('/profile')])
      .then(([jobResponse, profileResponse]) => {
        setJob(jobResponse.data.job);
        setProfile(profileResponse.data.profile);
        setResumeUrl(profileResponse.data.profile.resumeUrl || '');
      })
      .catch(() => setError('Could not load the job or your profile. Please try again.'));
  }, [id]);

  async function uploadResume(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    setError('');
    if (!/\.(pdf|docx)$/i.test(file.name)) {
      setError('Choose a PDF or DOCX resume.');
      event.target.value = '';
      return;
    }
    const formData = new FormData();
    formData.append('resume', file);
    setBusy(true);
    try {
      const response = await api.post('/profile/resume', formData);
      setResumeUrl(response.data.resumeUrl);
      setProfile(current => ({ ...current, resumeUrl: response.data.resumeUrl }));
    } catch (uploadError) {
      setError(uploadError.response?.data?.message || 'Resume upload failed.');
    } finally {
      setBusy(false);
      event.target.value = '';
    }
  }

  async function submitApplication() {
    setBusy(true);
    setError('');
    try {
      const response = await api.post(`/applications/${id}`, {
        profile: {
          ...profile,
          email: profile.email || user?.email || ''
        },
        coverLetter,
        resumeUrl
      });
      setApplicationId(response.data.application._id);
      setTrackingOnly(response.data.application.deliveryStatus === 'external_tracking_only');
      setStep('success');
    } catch (submitError) {
      setError(submitError.response?.data?.message || 'Could not submit your application.');
    } finally {
      setBusy(false);
    }
  }

  if (!job || !profile) {
    return <section className="page-wrap narrow"><div className="loading">{error || 'Loading your application…'}</div></section>;
  }

  if (step === 'success') {
    return (
      <section className="page-wrap narrow">
        <div className="panel application-success">
          <CheckCircle2 size={46} />
          <div className="eyebrow dark">{trackingOnly ? 'APPLICATION RECORD SAVED' : 'APPLICATION SUBMITTED SUCCESSFULLY'}</div>
          <h1>{trackingOnly ? <>Your application is <em>tracked.</em></> : <>Your next step is <em>in motion.</em></>}</h1>
          <p>{trackingOnly
            ? <>Your application record for <b>{job.title}</b> at {job.company} was saved in TalentBridge. It was not sent to {job.source || 'the external employer'}.</>
            : <>Your application for <b>{job.title}</b> at {job.company} has been submitted.</>}</p>
          <p className="application-id">Application ID: <code>{applicationId}</code></p>
          <Link className="btn btn-primary" to={`/applications/${applicationId}`}>Track application</Link>
        </div>
      </section>
    );
  }

  const missingRequired = !profile.name?.trim() || !profile.email?.trim();
  function updateProfile(field, value) {
    setProfile(current => ({ ...current, [field]: value }));
  }

  return (
    <section className="page-wrap narrow application-form-page">
      <Link to={`/jobs/${id}`} className="back-link"><ArrowLeft size={16} /> Back to role</Link>
      <div className="page-heading">
        <div className="eyebrow dark">APPLICATION · {step === 'review' ? 'REVIEW' : 'YOUR DETAILS'}</div>
        <h1>Apply to <em>{job.company}.</em></h1>
        <p>{job.title} · {job.location || 'Not provided'}</p>
      </div>

      {job.status !== 'active' ? (
        <div className="panel empty-state">
          <b>This listing is no longer accepting applications.</b>
          <span>You can still review its details, but no new application record was created.</span>
          <Link className="btn btn-outline" to={`/jobs/${id}`}>Back to role details</Link>
        </div>
      ) : (
      <>
      {job.external && (
        <div className="notice" role="note">
          External listing · Source: {job.source || 'Not provided'}. Submitting below saves a tracking record in TalentBridge only; it does not send your application to the employer.
        </div>
      )}
      {step === 'form' ? (
        <form className="panel form-panel" onSubmit={event => {
          event.preventDefault();
          setError('');
          if (missingRequired) {
            setError('Your name and email are required.');
            return;
          }
          if (profile.skills?.length > 50 || profile.skills?.some(skill => skill.length > 80)) {
            setError('Enter up to 50 skills, with no more than 80 characters per skill.');
            return;
          }
          setStep('review');
        }}>
          <div className="application-profile-grid">
            {profileFields.map(([key, label]) => (
              <label key={key}>{label}
                <input
                  type={key === 'email' ? 'email' : 'text'}
                  value={key === 'email' ? profile.email || user?.email || '' : profile[key] || ''}
                  onChange={event => updateProfile(key, event.target.value)}
                  required={key === 'name' || key === 'email'}
                  maxLength={{
                    email: 254,
                    phone: 40,
                    location: 160,
                    education: 500,
                    experience: 2000,
                    name: 160
                  }[key]}
                />
              </label>
            ))}
          </div>
          <div className="application-skills">
            <label>Skills (comma-separated)
              <input
                value={(profile.skills || []).join(', ')}
                onChange={event => updateProfile(
                  'skills',
                  event.target.value.split(',').map(skill => skill.trim()).filter(Boolean)
                )}
                placeholder="Add skills separated by commas"
                maxLength={4096}
              />
            </label>
            <div className="detail-tags">
              {(profile.skills || []).length
                ? profile.skills.map(skill => <span className="tag" key={skill}>{skill}</span>)
                : <span className="muted-copy">No skills added to your profile yet.</span>}
            </div>
          </div>
          <div className="application-resume">
            <b>Resume</b>
            {resumeUrl
              ? <p className="notice">Resume attached to your profile. Upload a PDF or DOCX to replace it for this application.</p>
              : <p className="muted-copy">Upload a PDF or DOCX to add your resume to your profile and this application.</p>}
            <label className="upload-zone">
              <UploadCloud size={20} />
              <span>{busy ? 'Uploading resume…' : 'Choose PDF or DOCX resume'}</span>
              <input type="file" accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document" onChange={uploadResume} disabled={busy} />
            </label>
          </div>
          <label>Cover letter
            <textarea
              rows="6"
              maxLength="3000"
              value={coverLetter}
              onChange={event => setCoverLetter(event.target.value)}
              placeholder={job.external
                ? 'Optional note saved in TalentBridge only; it will not be sent to the external employer.'
                : 'Tell the employer why you’re interested in this role…'}
            />
          </label>
          {error && <div className="alert" role="alert">{error}</div>}
          <button className="btn btn-primary full" type="submit">Review application <ArrowRight size={16} /></button>
        </form>
      ) : (
        <div className="panel form-panel">
          <div className="panel-head"><div><div className="eyebrow dark">FINAL CHECK</div><h2>Review your application</h2></div></div>
          <div className="application-review-grid">
            {profileFields.map(([key, label]) => (
              <div key={key}><small>{label}</small><b>{key === 'email' ? profile.email || user?.email || '—' : profile[key] || '—'}</b></div>
            ))}
          </div>
          <div className="application-review-block">
            <small>Skills</small>
            <p>{profile.skills?.length ? profile.skills.join(', ') : 'No skills listed'}</p>
          </div>
          <div className="application-review-block">
            <small>Resume</small>
            <p>{resumeUrl ? 'Attached' : 'No resume attached'}</p>
          </div>
          <div className="application-review-block">
            <small>Cover letter</small>
            <p>{coverLetter || 'No cover letter provided'}</p>
          </div>
          {error && <div className="alert" role="alert">{error}</div>}
          <div className="application-review-actions">
            <button className="btn btn-outline" type="button" onClick={() => setStep('form')}>Edit application</button>
            <button className="btn btn-primary" type="button" disabled={busy} onClick={submitApplication}>
              {busy ? 'Saving…' : trackingOnly || job.external ? 'Save tracking record' : 'Submit application'}
            </button>
          </div>
        </div>
      )}
      </>
      )}
    </section>
  );
}
