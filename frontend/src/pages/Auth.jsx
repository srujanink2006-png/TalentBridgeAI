import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Sparkles } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function Auth({ mode }) {
  const { login, loginAdmin, register } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({
    name: '',
    email: '',
    password: '',
    role: 'seeker',
    companyName: ''
  });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const isAdmin = mode === 'admin';
  const isLogin = mode !== 'register';

  function change(event) {
    setForm(current => ({ ...current, [event.target.name]: event.target.value }));
  }

  async function submit(event) {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      const credentials = { email: form.email, password: form.password };
      const user = isAdmin
        ? await loginAdmin(credentials)
        : isLogin ? await login(credentials) : await register(form);
      navigate(isAdmin ? '/admin' : user.role === 'employer' ? '/employer' : user.role === 'admin' ? '/admin' : '/dashboard');
    } catch (requestError) {
      setError(requestError.response?.data?.message || (
        requestError.code === 'ERR_NETWORK'
          ? 'Cannot connect to the TalentBridge API. Confirm the backend server is running.'
          : 'Sign-in failed. Please try again.'
      ));
    } finally {
      setBusy(false);
    }
  }

  return <section className="auth-wrap">
    <div className="auth-aside">
      <div className="eyebrow"><Sparkles size={14} /> {isAdmin ? 'TALENTBRIDGE ADMINISTRATION' : 'A BETTER WAY FORWARD'}</div>
      <h1>{isAdmin
        ? <>Platform<br /><em>control</em><br />starts here.</>
        : <>Make your<br /><em>next move</em><br />matter.</>}
      </h1>
      <p>{isAdmin
        ? 'Authorized administrators can securely manage applications, employers, candidates and job listings.'
        : "Bring your skills, curiosity and ambition. We'll help you discover what's possible."}
      </p>
      <div className="auth-quote">
        {isAdmin ? 'Secure access for authorized administrators.' : '“The right opportunity can change everything.”'}
        <small>{isAdmin ? 'TalentBridge Admin' : 'TalentBridge community'}</small>
      </div>
    </div>
    <form className="auth-card" onSubmit={submit}>
      <div className="eyebrow dark">{isAdmin ? 'ADMINISTRATOR ACCESS' : isLogin ? 'WELCOME BACK' : 'YOUR NEXT CHAPTER'}</div>
      <h2>{isAdmin ? 'Admin sign in' : isLogin ? 'Sign in' : 'Create your account'}</h2>
      <p>{isAdmin
        ? 'Sign in with your provisioned administrator account.'
        : isLogin ? 'Pick up where you left off.' : 'Join a community built around opportunity.'}
      </p>
      {error && <div className="alert" role="alert">{error}</div>}
      {mode === 'register' && <>
        <label>Full name<input name="name" value={form.name} onChange={change} required minLength="2" placeholder="Your name" /></label>
        <label>I am joining as
          <select name="role" value={form.role} onChange={change}>
            <option value="seeker">Job seeker</option>
            <option value="employer">Employer</option>
          </select>
        </label>
        {form.role === 'employer' && <label>Company name<input name="companyName" value={form.companyName} onChange={change} required placeholder="Company or organization" /></label>}
      </>}
      <label>Email address<input type="email" name="email" value={form.email} onChange={change} required placeholder="you@example.com" /></label>
      <label>Password<input
        type="password"
        name="password"
        value={form.password}
        onChange={change}
        required
        minLength={isAdmin ? 12 : 8}
        placeholder={isAdmin ? 'Administrator password' : 'At least 8 characters'}
      /></label>
      <button className="btn btn-primary full" disabled={busy}>
        {busy ? 'Please wait…' : isLogin ? 'Sign in' : 'Create free account'} <ArrowRight size={17} />
      </button>
      <div className="auth-switch">
        {isAdmin
          ? <Link to="/login">Candidate or employer sign in</Link>
          : isLogin
            ? <>New to TalentBridge? <Link to="/register">Create an account</Link></>
            : <>Already have an account? <Link to="/login">Sign in</Link></>}
      </div>
      <small className="privacy-note">By continuing, you agree to use the platform respectfully and keep your account details secure.</small>
    </form>
  </section>;
}
