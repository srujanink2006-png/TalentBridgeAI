import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { Sparkles, BriefcaseBusiness, LayoutDashboard, LogOut, Menu, X, Bell, UserRound } from 'lucide-react';
import { useState } from 'react';
import { useAuth } from '../context/AuthContext';
export default function Layout({ children }) {
  const { user, logout } = useAuth(), [open, setOpen] = useState(false), navigate = useNavigate(), location = useLocation();
  const links = user ? (user.role === 'employer' ? [['/employer','Dashboard'],['/post-job','Post a job'],['/jobs','Explore talent jobs']] : user.role === 'admin' ? [['/admin','Admin console'],['/jobs','Browse jobs']] : [['/dashboard','My dashboard'],['/jobs','Explore jobs'],['/career','Career AI']]) : [['/jobs','Find jobs']];
  const workspaceLinks = user?.role === 'employer'
    ? [['/employer', 'Overview', LayoutDashboard], ['/post-job', 'Post a role', BriefcaseBusiness], ['/jobs', 'Browse jobs', BriefcaseBusiness]]
    : [['/dashboard', 'Overview', LayoutDashboard], ['/jobs', 'Find jobs', BriefcaseBusiness], ['/applications', 'My applications', BriefcaseBusiness], ['/resume-analyzer', 'AI Resume Analyzer', Sparkles], ['/saved-jobs', 'Saved jobs', BriefcaseBusiness], ['/profile', 'My profile', UserRound], ['/career', 'Career AI', Sparkles]];
  const showWorkspaceSidebar = user && ['seeker', 'employer'].includes(user.role)
    && /^\/(dashboard|applications|resume-analyzer|saved-jobs|employer|post-job|profile|career)(\/|$)/.test(location.pathname);
  if (location.pathname === '/') return children;
  return <div className="app-shell">
    <header className="topbar"><Link to="/home" className="brand"><span className="brand-mark"><Sparkles size={19}/></span><span>talent<span className="brand-accent">bridge</span><small>AI CAREER NETWORK</small></span></Link>
      <button className="mobile-menu" onClick={() => setOpen(!open)}>{open ? <X/> : <Menu/>}</button>
      <nav className={open ? 'nav open' : 'nav'}>{links.map(([to,label])=><NavLink key={to} to={to} onClick={()=>setOpen(false)}>{label}</NavLink>)}</nav>
      <div className="top-actions">{user ? <><span className="user-chip"><span className="avatar">{user.name?.[0]}</span>{user.name?.split(' ')[0]}</span>{user.role!=='admin'&&<><button className="icon-button" title="Notifications" onClick={()=>navigate('/notifications')}><Bell size={18}/></button><button className="icon-button" title="Profile" onClick={()=>navigate('/profile')}><UserRound size={18}/></button></>}<button className="icon-button" title="Sign out" onClick={()=>{logout();navigate(user.role==='admin'?'/admin/login':'/login')}}><LogOut size={18}/></button></> : <><Link className="login-link" to="/login">Log in</Link><Link className="btn btn-primary btn-small" to="/register">Get started</Link></>}</div>
    </header><main className={showWorkspaceSidebar ? 'workspace-main' : ''}>
      {showWorkspaceSidebar && <aside className="workspace-sidebar">
        <div className="workspace-sidebar-title">WORKSPACE</div>
        {workspaceLinks.map(([to, label, Icon]) => <NavLink key={to} to={to} end={to === '/employer' || to === '/dashboard'}><Icon size={16}/><span>{label}</span></NavLink>)}
      </aside>}
      <div className={showWorkspaceSidebar ? 'workspace-content' : ''}>{children}</div>
    </main><footer className="footer"><div className="brand"><span className="brand-mark"><Sparkles size={17}/></span> talent<span className="brand-accent">bridge</span></div><span>Opportunity should be accessible to everyone.</span><span>© {new Date().getFullYear()} TalentBridge AI</span></footer>
  </div>;
}
