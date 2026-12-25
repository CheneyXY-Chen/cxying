export type PlayerColor = 'black' | 'white' | 'spectator';
export type GameStatus = 'connecting' | 'waiting' | 'playing' | 'finished';

export interface RoomPlayer {
  black: string | null;
  white: string | null;
}

export interface RoomInfo {
  room_id: string;
  status: string;
  black: string | null;
  white: string | null;
  move_count: number;
}

export interface WsInitMsg {
  type: 'init';
  room_id: string;
  board: number[][];
  current_player: number;
  players: RoomPlayer;
  status: string;
  winner: string | null;
  my_color: string;
  board_size: number;
}

export interface WsMoveMsg {
  type: 'move';
  r: number;
  c: number;
  player: number;
  current_player: number;
  status: string;
  winner: string | null;
}

export interface WsPlayerJoinedMsg {
  type: 'player_joined';
  username: string;
  players: RoomPlayer;
  status: string;
}

export interface WsPlayerLeftMsg {
  type: 'player_left';
  username: string;
}

export interface WsRestartMsg {
  type: 'restart';
  board: number[][];
  current_player: number;
  status: string;
  winner: string | null;
}

export interface WsErrorMsg {
  type: 'error';
  message: string;
}

export type WsMessage = WsInitMsg | WsMoveMsg | WsPlayerJoinedMsg | WsPlayerLeftMsg | WsRestartMsg | WsErrorMsg;
