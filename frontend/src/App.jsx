import {BrowserRouter,Routes,Route} from 'react-router-dom';
import {AuthProvider} from './context/AuthContext';
import Layout from './components/Layout';
import Protected from './components/Protected';
import Home from './pages/Home';
import Intro from './pages/Intro';
import Auth from './pages/Auth';
import Jobs from './pages/Jobs';
import JobDetails from './pages/JobDetails';
import Dashboard from './pages/Dashboard';
import {Employer,PostJob,Applicants} from './pages/Employer';
import {Profile,Career} from './pages/ProfileCareer';
import Admin from './pages/Admin';
import Notifications from './pages/Notifications';
export default function App(){return <BrowserRouter><AuthProvider><Layout><Routes>
<Route path="/" element={<Intro/>}/><Route path="/home" element={<Home/>}/><Route path="/login" element={<Auth mode="login"/>}/><Route path="/register" element={<Auth mode="register"/>}/><Route path="/jobs" element={<Jobs/>}/><Route path="/jobs/:id" element={<JobDetails/>}/>
<Route path="/dashboard" element={<Protected roles={['seeker']}><Dashboard/></Protected>}/><Route path="/profile" element={<Protected><Profile/></Protected>}/><Route path="/career" element={<Protected><Career/></Protected>}/><Route path="/notifications" element={<Protected><Notifications/></Protected>}/>
<Route path="/employer" element={<Protected roles={['employer']}><Employer/></Protected>}/><Route path="/post-job" element={<Protected roles={['employer']}><PostJob/></Protected>}/><Route path="/employer/job/:id" element={<Protected roles={['employer']}><Applicants/></Protected>}/><Route path="/admin" element={<Protected roles={['admin']}><Admin/></Protected>}/>
<Route path="*" element={<Home/>}/>
</Routes></Layout></AuthProvider></BrowserRouter>}
