import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { getToken, isAuthenticated } from './api';
import type { RoomInfo } from './features/gomoku/types';

export default function GameLobby() {
  const navigate = useNavigate();
  const { t } = useTranslation('gomoku');
  const { t: tc } = useTranslation('common');
  const [rooms, setRooms] = useState<RoomInfo[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!isAuthenticated()) { navigate('/'); return; }
    loadRooms();
    const timer = setInterval(loadRooms, 3000);
    return () => clearInterval(timer);
  }, [navigate]);

  const loadRooms = async () => {
    try {
      const token = getToken();
      const res = await fetch('/api/gomoku/rooms', {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (res.ok) {
        const data = await res.json();
        setRooms(data.rooms || []);
      }
    } catch { /* ignore */ }
    setLoading(false);
  };

  const createRoom = async () => {
    const token = getToken();
    try {
      const res = await fetch('/api/gomoku/rooms', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      });
      if (res.ok) {
        const data = await res.json();
        navigate(`/games/gomoku/${data.room_id}`);
      }
    } catch { /* ignore */ }
  };

  const statusLabel = (s: string) => {
    switch (s) {
      case 'waiting': return t('statusWaiting');
      case 'playing': return t('statusPlaying');
      case 'finished': return t('statusFinished');
      default: return s;
    }
  };

  return (
    <div className="lobby-page">
      <header className="lobby-header">
        <h1>🎮 {tc('games')}</h1>
        <button onClick={() => { localStorage.removeItem('lingxi_token'); window.location.href = '/'; }} className="logout-btn">{tc('logout')}</button>
      </header>
      <main className="lobby-main">
        <section className="create-section">
          <h2>{t('title')}</h2>
          <p>{t('lobbyDesc')}</p>
          <button onClick={createRoom} className="create-btn">➕ {t('createRoom')}</button>
        </section>
        <section className="rooms-section">
          <h3>{t('roomList')}</h3>
          {loading && <p>{tc('loading')}</p>}
          {!loading && rooms.length === 0 && <p className="empty-msg">{t('noRooms')}</p>}
          <ul className="room-list">
            {rooms.map((room) => (
              <li key={room.room_id} className="room-card" onClick={() => navigate(`/games/gomoku/${room.room_id}`)}>
                <div className="room-name">🏠 {room.room_id.slice(0, 8)}</div>
                <div className="room-status">
                  <span className={`badge ${room.status}`}>{statusLabel(room.status)}</span>
                  <span className="room-players">
                    ⚫ {room.black || '?'} vs ⚪ {room.white || '?'}
                  </span>
                </div>
                <div className="room-meta">
                  {room.move_count > 0 && <span>{room.move_count} {t('moves')}</span>}
                </div>
              </li>
            ))}
          </ul>
        </section>
      </main>
    </div>
  );
}
