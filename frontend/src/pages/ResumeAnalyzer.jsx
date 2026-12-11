import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, FileText, LoaderCircle, RefreshCw, Sparkles, Trash2, UploadCloud } from 'lucide-react';
import api from '../api';

const maxResumeBytes = 5 * 1024 * 1024;

function formatFileSize(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return 'Size unavailable';
  return bytes < 1024 * 1024
    ? `${Math.max(1, Math.round(bytes / 1024))} KB`
    : `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function valueOrMissing(value) {
  return value || 'Not detected in the resume';
}

function InfoList({ title, items, empty = 'Not detected in the resume' }) {
  return (
    <article className="panel resume-info-card">
      <h3>{title}</h3>
      {items?.length
        ? <ul>{items.map((item, index) => <li key={`${title}-${index}`}>{item}</li>)}</ul>
        : <p className="muted-copy">{empty}</p>}
    </article>
  );
}

function KeywordTags({ items }) {
  return items?.length
    ? <div className="detail-tags">{items.map(item => <span className="tag" key={item}>{item}</span>)}</div>
    : <p className="muted-copy">No relevant keywords detected.</p>;
}

export default function ResumeAnalyzer() {
  const fileInput = useRef(null);
  const [profile, setProfile] = useState(null);
  const [report, setReport] = useState(null);
  const [matches, setMatches] = useState([]);
  const [mode, setMode] = useState('');
  const [updatedAt, setUpdatedAt] = useState('');
  const [legacyAnalysis, setLegacyAnalysis] = useState('');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    api.get('/profile')
      .then(response => setProfile(response.data.profile))
      .catch(requestError => setError(requestError.response?.data?.message || 'Could not load your profile.'));
    api.get('/ai/resume-analysis')
      .then(response => {
        setReport(response.data.report || null);
        setMatches(response.data.matches || []);
        setMode(response.data.mode || '');
        setUpdatedAt(response.data.updatedAt || '');
        setLegacyAnalysis(response.data.analysis || '');
      })
      .catch(requestError => setError(requestError.response?.data?.message || 'Could not load your saved analysis.'));
  }, []);

  async function uploadResume(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    setError('');
    setNotice('');
    const extension = file.name.split('.').pop()?.toLowerCase();
    const allowedTypes = new Set([
      'application/pdf',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    ]);
    if (!['pdf', 'docx'].includes(extension) || !allowedTypes.has(file.type)) {
      setError('Choose a valid PDF or DOCX resume.');
      event.target.value = '';
      return;
    }
    if (file.size > maxResumeBytes) {
      setError('Resume files must be 5 MB or smaller.');
      event.target.value = '';
      return;
    }

    const formData = new FormData();
    formData.append('resume', file);
    setBusy('uploading');
    try {
      const response = await api.post('/profile/resume', formData);
      setProfile(current => ({
        ...current,
        resumeUrl: response.data.resumeUrl,
        resumeFilename: response.data.filename,
        resumeSize: response.data.size
      }));
      setReport(null);
      setMatches([]);
      setMode('');
      setUpdatedAt('');
      setLegacyAnalysis('');
      setNotice('Resume uploaded and text extracted. Review it to see analysis and job matches.');
    } catch (uploadError) {
      setError(uploadError.response?.data?.message || 'Resume upload or text extraction failed.');
    } finally {
      setBusy('');
      event.target.value = '';
    }
  }

  async function removeResume() {
    if (!window.confirm('Remove your uploaded resume and its saved analysis?')) return;
    setBusy('removing');
    setError('');
    setNotice('');
    try {
      await api.delete('/profile/resume');
      setProfile(current => ({
        ...current,
        resumeUrl: '',
        resumeText: '',
        resumeFilename: '',
        resumeSize: 0
      }));
      setReport(null);
      setMatches([]);
      setMode('');
      setUpdatedAt('');
      setLegacyAnalysis('');
      setNotice('Resume and saved analysis removed.');
    } catch (removeError) {
      setError(removeError.response?.data?.message || 'Could not remove your resume.');
    } finally {
      setBusy('');
    }
  }

  async function reviewResume() {
    if (!profile?.resumeUrl) {
      setError('Upload a readable PDF or DOCX resume first.');
      return;
    }
    setBusy('analyzing');
    setError('');
    setNotice('');
    try {
      const response = await api.post('/ai/analyze-resume', { force: Boolean(report) });
      setReport(response.data.report);
      setMatches(response.data.matches || []);
      setMode(response.data.mode || '');
      setUpdatedAt(response.data.updatedAt || '');
      setLegacyAnalysis(response.data.analysis || '');
      setNotice('Resume review and job matching are complete.');
    } catch (analysisError) {
      setReport(null);
      setMatches([]);
      setMode('');
      setUpdatedAt('');
      setError(analysisError.response?.data?.message || 'Resume analysis is unavailable. Please try again later.');
    } finally {
      setBusy('');
    }
  }

  if (!profile) {
    return <section className="page-wrap"><div className="loading">{error || 'Loading your resume workspace…'}</div></section>;
  }

  const filename = profile.resumeFilename || profile.resumeUrl?.split('/').pop() || '';
  const isBusy = Boolean(busy);

  return (
    <section className="page-wrap resume-analyzer-page">
      <div className="page-heading">
        <div className="eyebrow dark"><Sparkles size={14} /> AI CAREER TOOLKIT</div>
        <h1>AI Resume <em>Analyzer.</em></h1>
        <p>Review evidence from your resume and compare it with active jobs in TalentBridge.</p>
      </div>

      <section className="panel resume-upload-panel" aria-busy={isBusy}>
        <div className="resume-upload-heading">
          <div className="resume-icon"><FileText size={22} /></div>
          <div><h2>Your resume</h2><p>PDF or DOCX · Maximum 5 MB</p></div>
        </div>
        {profile.resumeUrl ? (
          <div className="resume-file-card">
            <FileText size={20} />
            <div><b>{filename || 'Uploaded resume'}</b><small>{formatFileSize(profile.resumeSize)}</small></div>
            <CheckCircle2 size={18} className="resume-ready-icon" />
          </div>
        ) : (
          <p className="muted-copy">Upload a text-readable resume to begin. Scanned PDFs without selectable text cannot be analyzed.</p>
        )}
        <div className="resume-upload-actions">
          <label className="btn btn-outline resume-picker">
            <UploadCloud size={17} /> {profile.resumeUrl ? 'Replace Resume' : 'Upload Resume'}
            <input
              ref={fileInput}
              type="file"
              accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
              onChange={uploadResume}
              disabled={isBusy}
            />
          </label>
          <button className="btn btn-primary" type="button" onClick={reviewResume} disabled={!profile.resumeUrl || isBusy}>
            {busy === 'analyzing' ? <><LoaderCircle className="resume-spin" size={17} /> Analyzing…</> : <><Sparkles size={17} /> {report ? 'Re-analyze Resume' : 'Review My Resume'}</>}
          </button>
          {profile.resumeUrl && (
            <button className="btn btn-outline resume-remove" type="button" onClick={removeResume} disabled={isBusy}>
              <Trash2 size={16} /> Remove
            </button>
          )}
        </div>
        {busy === 'uploading' && <div className="resume-progress" role="status"><span>Uploading and extracting resume text…</span><div><i /></div></div>}
        {busy === 'analyzing' && <div className="resume-progress" role="status"><span>Analyzing resume and matching active jobs…</span><div><i /></div></div>}
        {error && <div className="alert" role="alert">{error}</div>}
        {notice && <div className="notice" role="status">{notice}</div>}
        {mode && (
          <div className="career-ai-mode">
            {mode === 'openai' ? 'OpenAI-assisted review' : 'Built-in resume text review · AI service is not configured'}
            {updatedAt && <> · Saved {new Date(updatedAt).toLocaleString()}</>}
          </div>
        )}
        {legacyAnalysis && !report && <p className="muted-copy">A previous text review is available. Re-analyze this resume to generate the structured report and current job matches.</p>}
      </section>

      {report && (
        <section className="resume-analysis-section">
          <div className="resume-section-heading"><div><div className="eyebrow dark">RESUME ANALYSIS</div><h2>Evidence from your resume</h2></div></div>
          <article className="panel resume-summary-card"><h3>Resume summary</h3><p>{valueOrMissing(report.summary)}</p></article>
          <div className="resume-facts-grid">
            <article className="panel resume-info-card">
              <h3>Contact details detected</h3>
              <dl className="resume-facts-list">
                <div><dt>Full name</dt><dd>{valueOrMissing(report.fullName)}</dd></div>
                <div><dt>Email</dt><dd>{valueOrMissing(report.email)}</dd></div>
                <div><dt>Phone</dt><dd>{valueOrMissing(report.phone)}</dd></div>
                <div><dt>Location</dt><dd>{valueOrMissing(report.location)}</dd></div>
              </dl>
            </article>
            <InfoList title="Education" items={report.education} />
            <InfoList title="Work experience" items={report.workExperience} />
            <InfoList title="Technical skills" items={report.technicalSkills} />
            <InfoList title="Soft skills" items={report.softSkills} />
            <InfoList title="Projects" items={report.projects} />
            <InfoList title="Certifications" items={report.certifications} />
            <InfoList title="Achievements" items={report.achievements} />
            <article className="panel resume-info-card">
              <h3>Relevant keywords found</h3>
              <KeywordTags items={report.keywords} />
            </article>
            <InfoList title="Strengths detected" items={report.strengths} />
            <InfoList title="Sections to review" items={report.weakAreas} empty="No missing section signals detected." />
            <InfoList title="Improvement suggestions" items={report.suggestions} />
            <InfoList title="Keyword suggestions" items={report.keywordSuggestions} />
            <InfoList title="Formatting suggestions" items={report.formattingSuggestions} />
          </div>
          {mode === 'built-in' && (
            <p className="muted-copy">This is a built-in text review, not an OpenAI-generated analysis. Extracted details are based on text found in your resume.</p>
          )}
        </section>
      )}

      <section className="resume-matches-section">
        <div className="resume-section-heading">
          <div><div className="eyebrow dark">JOB MATCHING</div><h2>Active jobs that may fit</h2></div>
        </div>
        <div className="notice resume-match-disclaimer" role="note">
          Match percentages are estimates based on text in your resume and active job listings; they do not guarantee selection or employment. The score is earned weighted points divided by the available weighted points. Criteria missing from a listing are excluded, and missing resume evidence for a stated criterion earns no points.
        </div>
        {!report ? (
          <div className="panel empty-state"><Sparkles /><b>Review your resume to see job matches</b><span>Matches are calculated from your resume and active MongoDB job postings.</span></div>
        ) : matches.length ? (
          <div className="resume-match-list">
            {matches.map(match => (
              <article className="panel resume-match-card" key={match.jobId}>
                <div className="resume-match-header">
                  <div><div className="eyebrow dark">{match.company}</div><h3>{match.title}</h3><p>{match.location} · {match.type} · {match.experienceLevel}</p></div>
                  <div className={`resume-match-score resume-match-${match.category.toLowerCase().replace(/\s+/g, '-')}`}>
                    <b>{match.matchPercentage}%</b><span>{match.category}</span>
                  </div>
                </div>
                <p className="resume-match-explanation">{match.whyMatch}</p>
                <details className="resume-requirements">
                  <summary>How this estimate was calculated</summary>
                  {match.scoreBreakdown ? (
                    <>
                      <p>{match.scoreBreakdown.formula}</p>
                      <p>
                        {match.scoreBreakdown.earnedPoints} of {match.scoreBreakdown.availablePoints} available points
                        {' '}· {match.scoreBreakdown.coveragePercent}% of the scoring criteria were available in this listing.
                      </p>
                      <ul>
                        {match.scoreBreakdown.components?.map((component, index) => (
                          <li key={`${component.label}-${index}`}>
                            <b>{component.label}:</b> {component.maxPoints
                              ? `${component.points}/${component.maxPoints} points`
                              : 'not scored'} — {component.evidence}
                          </li>
                        ))}
                      </ul>
                    </>
                  ) : <p className="muted-copy">A detailed score breakdown is unavailable for this result.</p>}
                </details>
                <div className="resume-match-facts">
                  <div><b>{match.requiredSkillsLabel || 'Required / listed skills'} found in resume</b><KeywordTags items={match.matchingRequiredSkills ?? match.matchingSkills} /></div>
                  <div><b>Required / listed skills not found</b><KeywordTags items={match.missingRequiredSkills ?? match.missingSkills} /></div>
                  <div><b>Preferred skills found in resume</b><KeywordTags items={match.matchingPreferredSkills} /></div>
                  <div><b>Preferred skills not found</b><KeywordTags items={match.missingPreferredSkills} /></div>
                  <div><b>Education</b><p>{match.educationCompatibility}</p></div>
                  <div><b>Experience</b><p>{match.experienceCompatibility}</p></div>
                  <div><b>Location</b><p>{match.locationCompatibility}</p></div>
                </div>
                <details className="resume-requirements">
                  <summary>View Company Requirements</summary>
                  {match.requirements.length
                    ? <ul>{match.requirements.map((item, index) => <li key={`req-${index}`}>{item}</li>)}</ul>
                    : <p className="muted-copy">Not provided in this listing.</p>}
                  {match.description && <p className="resume-requirement-description">{match.description}</p>}
                  {match.responsibilities.length > 0 && <ul>{match.responsibilities.map((item, index) => <li key={`resp-${index}`}>{item}</li>)}</ul>}
                  {match.source && <small>Listing source: {match.source}</small>}
                </details>
                <div className="resume-match-actions">
                  <Link className="btn btn-outline btn-small" to={`/jobs/${match.jobId}`}>View Job Details</Link>
                  <Link className="btn btn-primary btn-small" to={`/jobs/${match.jobId}/apply`}>Apply Now</Link>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="panel empty-state"><FileText /><b>No active jobs are available to match right now</b><span>Try again after active job postings are available.</span><Link className="btn btn-outline" to="/jobs">Browse jobs</Link></div>
        )}
      </section>
    </section>
  );
}
