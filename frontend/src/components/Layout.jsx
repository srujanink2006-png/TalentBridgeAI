import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { Sparkles, BriefcaseBusiness, LayoutDashboard, LogOut, Menu, X, Bell, UserRound } from 'lucide-react';
import { useState } from 'react';
import { useAuth } from '../context/AuthContext';
export default function Layout({ children }) {
  const { user, logout } = useAuth(), [open, setOpen] = useState(false), navigate = useNavigate(), location = useLocation();
  const links = user ? (user.role === 'employer' ? [['/employer','Dashboard'],['/post-job','Post a job'],['/jobs','Explore talent jobs']] : user.role === 'admin' ? [['/admin','Admin console'],['/jobs','Browse jobs']] : [['/dashboard','My dashboard'],['/jobs','Explore jobs'],['/career','Career AI']]) : [['/jobs','Find jobs']];
  if (location.pathname === '/') return children;
  return <div className="app-shell">
    <header className="topbar"><Link to="/home" className="brand"><span className="brand-mark"><Sparkles size={19}/></span><span>talent<span className="brand-accent">bridge</span><small>AI CAREER NETWORK</small></span></Link>
      <button className="mobile-menu" onClick={() => setOpen(!open)}>{open ? <X/> : <Menu/>}</button>
      <nav className={open ? 'nav open' : 'nav'}>{links.map(([to,label])=><NavLink key={to} to={to} onClick={()=>setOpen(false)}>{label}</NavLink>)}</nav>
      <div className="top-actions">{user ? <><span className="user-chip"><span className="avatar">{user.name?.[0]}</span>{user.name?.split(' ')[0]}</span><button className="icon-button" title="Notifications" onClick={()=>navigate('/notifications')}><Bell size={18}/></button><button className="icon-button" title="Profile" onClick={()=>navigate('/profile')}><UserRound size={18}/></button><button className="icon-button" title="Sign out" onClick={()=>{logout();navigate('/login')}}><LogOut size={18}/></button></> : <><Link className="login-link" to="/login">Log in</Link><Link className="btn btn-primary btn-small" to="/register">Get started</Link></>}</div>
    </header><main>{children}</main><footer className="footer"><div className="brand"><span className="brand-mark"><Sparkles size={17}/></span> talent<span className="brand-accent">bridge</span></div><span>Opportunity should be accessible to everyone.</span><span>© {new Date().getFullYear()} TalentBridge AI</span></footer>
  </div>;
}
