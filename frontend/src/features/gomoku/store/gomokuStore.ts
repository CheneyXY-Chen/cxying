import { create } from 'zustand';
import type { PlayerColor, GameStatus, RoomPlayer } from '../types';

const BOARD_SIZE = 15;

interface GomokuState {
  board: number[][];
  currentPlayer: number;
  players: RoomPlayer;
  status: GameStatus;
  winner: string | null;
  myColor: PlayerColor;
  roomId: string;
  errorMsg: string;
  lastMove: { r: number; c: number } | null;
  setBoard: (board: number[][]) => void;
  setCurrentPlayer: (p: number) => void;
  setPlayers: (p: RoomPlayer) => void;
  setStatus: (s: GameStatus) => void;
  setWinner: (w: string | null) => void;
  setMyColor: (c: PlayerColor) => void;
  setRoomId: (id: string) => void;
  setErrorMsg: (msg: string) => void;
  setLastMove: (m: { r: number; c: number } | null) => void;
  reset: () => void;
}

const emptyBoard = () => Array.from({ length: BOARD_SIZE }, () => Array(BOARD_SIZE).fill(0));

export const useGomokuStore = create<GomokuState>((set) => ({
  board: emptyBoard(),
  currentPlayer: 1,
  players: { black: null, white: null },
  status: 'connecting',
  winner: null,
  myColor: 'spectator',
  roomId: '',
  errorMsg: '',
  lastMove: null,
  setBoard: (board) => set({ board }),
  setCurrentPlayer: (currentPlayer) => set({ currentPlayer }),
  setPlayers: (players) => set({ players }),
  setStatus: (status) => set({ status }),
  setWinner: (winner) => set({ winner }),
  setMyColor: (myColor) => set({ myColor }),
  setRoomId: (roomId) => set({ roomId }),
  setErrorMsg: (errorMsg) => set({ errorMsg }),
  setLastMove: (lastMove) => set({ lastMove }),
  reset: () => set({
    board: emptyBoard(),
    currentPlayer: 1,
    players: { black: null, white: null },
    status: 'connecting',
    winner: null,
    myColor: 'spectator',
    roomId: '',
    errorMsg: '',
    lastMove: null,
  }),
}));
