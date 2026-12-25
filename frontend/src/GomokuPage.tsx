import { useEffect, useRef, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { getToken, isAuthenticated } from './api';
import { useGomokuStore } from './features/gomoku/store/gomokuStore';
import type { WsMessage } from './features/gomoku/types';
import confetti from 'canvas-confetti';
import gsap from 'gsap';
import { Howl } from 'howler';
import Peer, { MediaConnection } from 'peerjs';

const BOARD_SIZE = 15;
const CELL = 40;
const PAD = 30;
const CANVAS_SIZE = CELL * (BOARD_SIZE - 1) + PAD * 2;

const winSound = new Howl({
  src: ['data:audio/wav;base64,UklGRnoGAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQoGAACBhYqFbF1fdJivrJBhNjVgipW...'],
  volume: 0.5,
});

export default function GomokuPage() {
  const { roomId } = useParams<{ roomId: string }>();
  const navigate = useNavigate();
  const { t } = useTranslation('gomoku');
  const { t: tc } = useTranslation('common');

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const peerRef = useRef<Peer | null>(null);
  const callRef = useRef<MediaConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);
  const animatingRef = useRef(false);

  const {
    board, currentPlayer, players, status, winner, myColor, errorMsg, lastMove,
    setBoard, setCurrentPlayer, setPlayers, setStatus, setWinner, setMyColor,
    setRoomId, setErrorMsg, setLastMove, reset,
  } = useGomokuStore();

  useEffect(() => {
    if (!isAuthenticated()) { navigate('/'); return; }
    setRoomId(roomId || '');
    connectWs(roomId || '');
    return () => { cleanup(); };
  }, [roomId]);

  const cleanup = () => {
    wsRef.current?.close();
    callRef.current?.close();
    peerRef.current?.destroy();
    localStreamRef.current?.getTracks().forEach(t => t.stop());
  };

  const connectWs = (rid: string) => {
    const token = getToken();
    if (!token) { navigate('/'); return; }
    const proto = location.protocol === 'https:' ? 'wss' : 'ws';
    const ws = new WebSocket(`${proto}://${location.host}/api/ws/gomoku/${rid}?token=${token}`);
    wsRef.current = ws;
    ws.onopen = () => setStatus('connecting');
    ws.onmessage = (e) => handleMsg(JSON.parse(e.data));
    ws.onerror = () => setErrorMsg(tc('wsFailed'));
    ws.onclose = () => setStatus('connecting');
  };

  const handleMsg = (msg: WsMessage) => {
    switch (msg.type) {
      case 'init':
        setBoard(msg.board);
        setCurrentPlayer(msg.current_player);
        setPlayers(msg.players);
        setStatus(msg.status as any);
        setWinner(msg.winner);
        setMyColor(msg.my_color as any);
        setRoomId(msg.room_id);
        break;
      case 'move': {
        const nb = board.map(r => [...r]);
        nb[msg.r][msg.c] = msg.player;
        setBoard(nb);
        setCurrentPlayer(msg.current_player);
        setStatus(msg.status as any);
        setWinner(msg.winner);
        setLastMove({ r: msg.r, c: msg.c });
        animateStone(msg.r, msg.c, msg.player);
        if (msg.winner) triggerWinEffect();
        break;
      }
      case 'player_joined':
        setPlayers(msg.players);
        setStatus(msg.status as any);
        break;
      case 'player_left':
        break;
      case 'restart':
        setBoard(msg.board);
        setCurrentPlayer(msg.current_player);
        setStatus(msg.status as any);
        setWinner(msg.winner);
        setLastMove(null);
        break;
      case 'error':
        setErrorMsg(msg.message);
        break;
    }
  };

  const drawBoard = useCallback((b: number[][], last: { r: number; c: number } | null) => {
    const cvs = canvasRef.current;
    if (!cvs) return;
    const ctx = cvs.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#e8c97a';
    ctx.fillRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
    ctx.strokeStyle = '#5a3e1b';
    ctx.lineWidth = 1;
    for (let i = 0; i < BOARD_SIZE; i++) {
      const p = PAD + i * CELL;
      ctx.beginPath(); ctx.moveTo(PAD, p); ctx.lineTo(CANVAS_SIZE - PAD, p); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(p, PAD); ctx.lineTo(p, CANVAS_SIZE - PAD); ctx.stroke();
    }
    // Star points
    const stars = [3, 7, 11];
    ctx.fillStyle = '#5a3e1b';
    for (const r of stars) for (const c of stars) {
      ctx.beginPath();
      ctx.arc(PAD + c * CELL, PAD + r * CELL, 3, 0, Math.PI * 2);
      ctx.fill();
    }
    // Stones
    for (let r = 0; r < BOARD_SIZE; r++) {
      for (let c = 0; c < BOARD_SIZE; c++) {
        if (b[r][c] !== 0) drawStone(ctx, r, c, b[r][c], 1);
      }
    }
    // Last move marker
    if (last) {
      const x = PAD + last.c * CELL, y = PAD + last.r * CELL;
      ctx.strokeStyle = '#ff3333';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y, 6, 0, Math.PI * 2);
      ctx.stroke();
    }
  }, []);

  const drawStone = (ctx: CanvasRenderingContext2D, r: number, c: number, player: number, scale: number) => {
    const x = PAD + c * CELL, y = PAD + r * CELL;
    const radius = (CELL / 2 - 2) * scale;
    const grad = ctx.createRadialGradient(x - 3, y - 3, 2, x, y, radius);
    if (player === 1) {
      grad.addColorStop(0, '#555'); grad.addColorStop(1, '#000');
    } else {
      grad.addColorStop(0, '#fff'); grad.addColorStop(1, '#ddd');
    }
    ctx.fillStyle = grad;
    ctx.shadowColor = 'rgba(0,0,0,0.4)';
    ctx.shadowBlur = 4 * scale;
    ctx.shadowOffsetX = 2 * scale;
    ctx.shadowOffsetY = 2 * scale;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowColor = 'transparent';
  };

  const animateStone = (r: number, c: number, player: number) => {
    if (animatingRef.current) return;
    animatingRef.current = true;
    const obj = { scale: 0 };
    gsap.to(obj, {
      scale: 1, duration: 0.3, ease: 'back.out(1.7)',
      onUpdate: () => {
        drawBoard(board, lastMove);
        const ctx = canvasRef.current?.getContext('2d');
        if (ctx) drawStone(ctx, r, c, player, obj.scale);
      },
      onComplete: () => { animatingRef.current = false; drawBoard(board, { r, c }); },
    });
  };

  const triggerWinEffect = () => {
    confetti({ particleCount: 150, spread: 70, origin: { y: 0.6 } });
    try { winSound.play(); } catch {}
  };

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (status !== 'playing' || winner || myColor === 'spectator') return;
    const rect = canvasRef.current!.getBoundingClientRect();
    const scaleX = CANVAS_SIZE / rect.width;
    const scaleY = CANVAS_SIZE / rect.height;
    const x = (e.clientX - rect.left) * scaleX;
    const y = (e.clientY - rect.top) * scaleY;
    const c = Math.round((x - PAD) / CELL);
    const r = Math.round((y - PAD) / CELL);
    if (r < 0 || r >= BOARD_SIZE || c < 0 || c >= BOARD_SIZE) return;
    if (board[r][c] !== 0) return;
    const expectedColor = myColor === 'black' ? 1 : 2;
    if (currentPlayer !== expectedColor) return;
    wsRef.current?.send(JSON.stringify({ action: 'move', r, c }));
  };

  useEffect(() => { drawBoard(board, lastMove); }, [board, lastMove, drawBoard]);

  // PeerJS voice
  const initVoice = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      localStreamRef.current = stream;
      const peer = new Peer();
      peerRef.current = peer;
      peer.on('open', () => {
        wsRef.current?.send(JSON.stringify({ action: 'set_peer_id', peer_id: peer.id }));
      });
      peer.on('call', (call) => {
        call.answer(stream);
        callRef.current = call;
        call.on('stream', (rs) => {
          if (remoteAudioRef.current) { remoteAudioRef.current.srcObject = rs; remoteAudioRef.current.play().catch(() => {}); }
        });
      });
    } catch { /* mic denied */ }
  };

  const toggleMic = () => {
    const track = localStreamRef.current?.getAudioTracks()[0];
    if (track) track.enabled = !track.enabled;
  };

  const copyRoomLink = () => {
    const link = `${location.origin}/games/gomoku/${roomId}`;
    navigator.clipboard.writeText(link).catch(() => {});
  };

  const requestRestart = () => {
    wsRef.current?.send(JSON.stringify({ action: 'restart' }));
  };

  const statusText = () => {
    if (winner) return t('winner', { name: winner === 'draw' ? t('draw') : winner });
    if (status === 'waiting') return t('waitingOpponent');
    if (status === 'playing') return currentPlayer === 1 ? t('blackTurn') : t('whiteTurn');
    return tc('loading');
  };

  return (
    <div className="gomoku-page">
      <header className="gomoku-header">
        <button onClick={() => navigate('/games')} className="back-btn">← {tc('backToLobby')}</button>
        <h1>🎯 {t('title')}</h1>
        <div className="header-actions">
          <button onClick={toggleMic} className="mic-btn">🎤</button>
        </div>
      </header>
      <main className="gomoku-main">
        <div className="board-container">
          <canvas ref={canvasRef} width={CANVAS_SIZE} height={CANVAS_SIZE} onClick={handleCanvasClick} className="board-canvas" />
        </div>
        <aside className="game-panel">
          <div className="status-card">
            <p className="status-text">{statusText()}</p>
            {errorMsg && <p className="error-msg">{errorMsg}</p>}
          </div>
          <div className="players-card">
            <div className={`player-row ${myColor === 'black' ? 'me' : ''}`}>
              <span className="stone-icon black">●</span>
              <span>{players.black || t('emptySeat')}</span>
              {myColor === 'black' && <span className="me-tag">{t('you')}</span>}
            </div>
            <div className={`player-row ${myColor === 'white' ? 'me' : ''}`}>
              <span className="stone-icon white">●</span>
              <span>{players.white || t('emptySeat')}</span>
              {myColor === 'white' && <span className="me-tag">{t('you')}</span>}
            </div>
          </div>
          {status === 'waiting' && roomId && (
            <div className="share-section">
              <p className="share-hint">{t('shareHint')}</p>
              <button onClick={copyRoomLink} className="copy-btn">📋 {tc('copyLink')}</button>
            </div>
          )}
          {winner && (
            <button onClick={requestRestart} className="restart-btn">{t('restart')}</button>
          )}
          <button onClick={initVoice} className="voice-btn">📞 {t('enableVoice')}</button>
        </aside>
      </main>
      <audio ref={remoteAudioRef} autoPlay />
    </div>
  );
}
