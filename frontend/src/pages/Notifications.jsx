import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell } from 'lucide-react';
import api from '../api';

export default function Notifications() {
  const [items, setItems] = useState([]);
  const [error, setError] = useState('');
  const navigate = useNavigate();

  useEffect(() => {
    api.get('/notifications')
      .then(response => setItems(response.data.notifications))
      .catch(requestError => setError(requestError.response?.data?.message || 'Could not load notifications.'));
  }, []);

  async function openNotification(notification) {
    if (!notification.read) {
      try {
        await api.patch(`/notifications/${notification._id}/read`);
        setItems(current => current.map(item => item._id === notification._id ? { ...item, read: true } : item));
      } catch (requestError) {
        setError(requestError.response?.data?.message || 'Could not mark notification as read.');
        return;
      }
    }
    if (notification.link) navigate(notification.link);
  }

  return (
    <section className="page-wrap narrow">
      <div className="page-heading"><div className="eyebrow dark">YOUR UPDATES</div><h1>Stay in the <em>loop.</em></h1></div>
      {error && <div className="alert" role="alert">{error}</div>}
      <div className="panel">
        {items.length ? items.map(notification => (
          <button
            type="button"
            className={`notification-row notification-button ${notification.read ? 'read' : ''}`}
            key={notification._id}
            onClick={() => openNotification(notification)}
          >
            <Bell size={18} />
            <span className="notification-content">
              <b>{notification.title}</b>
              <span>{notification.message}</span>
              <small>{new Date(notification.createdAt).toLocaleString()}</small>
            </span>
            {!notification.read && <span className="pulse-dot" />}
          </button>
        )) : <div className="empty-state"><Bell /><b>You’re all caught up</b><span>Important updates will appear here.</span></div>}
      </div>
    </section>
  );
}
