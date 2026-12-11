import {useEffect,useState} from 'react';import {Sparkles,Save,Lightbulb} from 'lucide-react';import api from '../api';
export function Profile(){const[p,setP]=useState({name:'',headline:'',location:'',phone:'',skills:[],experience:'',education:''}),[msg,setMsg]=useState('');useEffect(()=>{api.get('/profile').then(r=>setP({...r.data.profile,skills:r.data.profile.skills||[]})).catch(()=>{});},[]);function ch(e){setP({...p,[e.target.name]:e.target.value});}async function save(e){e.preventDefault();try{await api.put('/profile',{...p,skills:typeof p.skills==='string'?p.skills.split(',').map(s=>s.trim()):p.skills});setMsg('Profile saved.');}catch{setMsg('Unable to save profile.');}}return <section className="page-wrap narrow"><div className="page-heading"><div className="eyebrow dark">YOUR STORY</div><h1>Let your skills <em>speak.</em></h1><p>A complete profile helps employers understand the value you bring.</p></div><form className="panel form-panel" onSubmit={save}><label>Full name<input name="name" value={p.name||''} onChange={ch}/></label><label>Professional headline<input name="headline" value={p.headline||''} onChange={ch} placeholder="e.g. Aspiring frontend developer"/></label><label>Location<input name="location" value={p.location||''} onChange={ch}/></label><label>Phone<input name="phone" value={p.phone||''} onChange={ch}/></label><label>Skills (comma separated)<input value={Array.isArray(p.skills)?p.skills.join(', '):p.skills||''} onChange={e=>setP({...p,skills:e.target.value})}/></label><label>Experience<textarea name="experience" value={p.experience||''} onChange={ch} rows="4"/></label><label>Education<textarea name="education" value={p.education||''} onChange={ch} rows="3"/></label><button className="btn btn-primary full"><Save size={17}/> Save profile</button>{msg&&<div className="notice">{msg}</div>}</form></section>}
export function Career() {
  const [goal, setGoal] = useState('');
  const [context, setContext] = useState('');
  const [advice, setAdvice] = useState('');
  const [adviceMode, setAdviceMode] = useState('');
  const [adviceError, setAdviceError] = useState('');
  const [role, setRole] = useState('');
  const [questions, setQuestions] = useState('');
  const [questionsMode, setQuestionsMode] = useState('');
  const [questionsError, setQuestionsError] = useState('');
  const [busy, setBusy] = useState(false);

  async function run(path, body, setResult, setMode, setError) {
    setBusy(true);
    setError('');
    setResult('');
    setMode('');
    try {
      const response = await api.post(path, body);
      setResult(response.data.advice || response.data.questions);
      setMode(response.data.mode || 'openai');
    } catch (error) {
      const message = error.response?.data?.message || 'Could not reach the AI service.';
      setError(/AI is not configured/i.test(message)
        ? 'AI is not configured. Add your valid OPENAI_API_KEY to backend/.env, then restart the backend.'
        : message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="page-wrap narrow career-page">
      <div className="page-heading">
        <div className="eyebrow dark"><Sparkles size={14} /> CAREER STUDIO</div>
        <h1>Small steps. <em>Big momentum.</em></h1>
        <p>Get practical career and interview guidance. OpenAI-powered responses are used when configured; a built-in, rule-based guide works without an API key.</p>
      </div>
      <div className="panel form-panel">
        <div className="ai-heading">
          <div className="ai-orb"><Lightbulb /></div>
          <div><h2>Your career guide</h2><p>Tell us where you want to go.</p></div>
        </div>
        <label>What is your career goal?<input value={goal} onChange={event => setGoal(event.target.value)} placeholder="e.g. Get my first data analyst role" /></label>
        <label>Anything else we should know?<textarea rows="3" value={context} onChange={event => setContext(event.target.value)} placeholder="Your current skills, interests, constraints…" /></label>
        <button className="btn btn-primary full" disabled={busy || !goal} onClick={() => run('/ai/career-advice', { goal, context }, setAdvice, setAdviceMode, setAdviceError)}>
          {busy ? 'Thinking…' : 'Create my action plan'} <Sparkles size={16} />
        </button>
        {adviceError && <div className="career-ai-error" role="alert">{adviceError}</div>}
        {advice && <><div className="career-ai-mode">{adviceMode === 'built-in' ? 'Built-in structured guidance · no external AI used' : 'AI-generated guidance · review before using'}</div><div className="ai-result">{advice}</div></>}
      </div>
      <div className="panel form-panel">
        <h2>Interview practice</h2>
        <p>Generate role-specific questions to help you prepare.</p>
        <label>Target role<input value={role} onChange={event => setRole(event.target.value)} placeholder="e.g. Graduate software engineer" /></label>
        <button className="btn btn-outline full" disabled={busy || !role} onClick={() => run('/ai/interview', { role }, setQuestions, setQuestionsMode, setQuestionsError)}>
          Generate practice questions <Sparkles size={16} />
        </button>
        {questionsError && <div className="career-ai-error" role="alert">{questionsError}</div>}
        {questions && <><div className="career-ai-mode">{questionsMode === 'built-in' ? 'Built-in structured practice · no external AI used' : 'AI-generated practice · review before using'}</div><div className="ai-result">{questions}</div></>}
      </div>
    </section>
  );
}
