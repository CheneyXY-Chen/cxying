import { useState, useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import AuthPage from './AuthPage';
import GameLobby from './GameLobby';
import GomokuPage from './GomokuPage';
import { isAuthenticated, clearToken, getMe, fetchItems, createItem, deleteItem } from './api';

interface Item {
  id: number;
  name: string;
  description: string;
  created_at: string;
}

function Dashboard() {
  const [username, setUsername] = useState('');
  const [items, setItems] = useState<Item[]>([]);
  const [name, setName] = useState('');
  const [desc, setDesc] = useState('');

  useEffect(() => {
    getMe().then((u) => setUsername(u.username)).catch(() => {});
    loadItems();
  }, []);

  const loadItems = () => {
    fetchItems().then(setItems).catch(console.error);
  };

  const handleLogout = () => {
    clearToken();
    window.location.href = '/';
  };

  const addItem = async () => {
    if (!name.trim()) return;
    await createItem(name, desc);
    setName('');
    setDesc('');
    loadItems();
  };

  const removeItem = async (id: number) => {
    await deleteItem(id);
    loadItems();
  };

  return (
    <div className="app-wrapper">
      <header className="app-header">
        <h2>📦 Projects Dashboard</h2>
        <div className="user-info">
          <a href="/games" className="nav-games-btn">🎮 Games</a>
          <span>👤 {username}</span>
          <button onClick={handleLogout} className="logout-btn">Logout</button>
        </div>
      </header>
      <main className="app-main">
        <div className="add-form">
          <input placeholder="Name" value={name} onChange={(e) => setName(e.target.value)} />
          <input placeholder="Description" value={desc} onChange={(e) => setDesc(e.target.value)} />
          <button onClick={addItem}>Add Item</button>
        </div>
        <ul className="item-list">
          {items.map((item) => (
            <li key={item.id} className="item-card">
              <div>
                <strong>{item.name}</strong>
                <p>{item.description}</p>
                <small>{item.created_at}</small>
              </div>
              <button onClick={() => removeItem(item.id)} className="delete-btn">✕</button>
            </li>
          ))}
          {items.length === 0 && <p className="empty-msg">No items yet. Add one above!</p>}
        </ul>
      </main>
    </div>
  );
}

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  if (!isAuthenticated()) {
    return <Navigate to="/" replace />;
  }
  return <>{children}</>;
}

function App() {
  const [authed, setAuthed] = useState(isAuthenticated());

  if (!authed) {
    return <AuthPage onAuthSuccess={() => setAuthed(true)} />;
  }

  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Dashboard />} />
        <Route path="/games" element={<ProtectedRoute><GameLobby /></ProtectedRoute>} />
        <Route path="/games/gomoku/:roomId" element={<ProtectedRoute><GomokuPage /></ProtectedRoute>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
