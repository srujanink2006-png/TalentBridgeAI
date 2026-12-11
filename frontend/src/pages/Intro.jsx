import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, BriefcaseBusiness, GraduationCap, Sparkles, Target } from 'lucide-react';

export default function Intro() {
  const navigate = useNavigate();

  useEffect(() => {
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const timeout = window.setTimeout(
      () => navigate('/login', { replace: true }),
      reducedMotion ? 1200 : 4200
    );
    return () => window.clearTimeout(timeout);
  }, [navigate]);

  return (
    <main className="intro-screen">
      <div className="intro-glow intro-glow-one" />
      <div className="intro-glow intro-glow-two" />
      <div className="intro-orbit intro-orbit-one" />
      <div className="intro-orbit intro-orbit-two" />

      <div className="intro-brand">
        <span className="intro-brand-mark"><Sparkles size={22} /></span>
        <span>talent<span>bridge</span></span>
      </div>

      <div className="intro-copy">
        <span className="intro-kicker">AI CAREER NETWORK</span>
        <h1>Your next chapter<br />starts <em>with possibility.</em></h1>
        <p>Find meaningful work, grow your skills, and move forward with confidence.</p>
        <div className="intro-prompt"><Sparkles size={16} /> Opening your career space</div>
      </div>

      <div className="intro-visual" aria-hidden="true">
        <div className="intro-center">
          <Sparkles size={36} />
          <span>CAREER<br />INTELLIGENCE</span>
        </div>
        <div className="intro-card intro-card-top">
          <Target size={19} />
          <span>Skills meet opportunity</span>
        </div>
        <div className="intro-card intro-card-right">
          <BriefcaseBusiness size={19} />
          <span>Find a role that fits</span>
        </div>
        <div className="intro-card intro-card-bottom">
          <GraduationCap size={19} />
          <span>Keep growing</span>
        </div>
      </div>

      <div className="intro-footer">
        <div className="intro-progress" aria-hidden="true"><span /></div>
        <span className="intro-caption">A better way forward</span>
        <button className="intro-skip" onClick={() => navigate('/login', { replace: true })}>
          Continue to sign in <ArrowRight size={16} />
        </button>
      </div>
    </main>
  );
}
