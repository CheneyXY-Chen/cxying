"""AI opponent for Gomoku – evaluation-based with attack/defense scoring."""
import random
from app.gomoku import BOARD_SIZE, EMPTY, BLACK, WHITE, DIRECTIONS, check_win

AI_NAME = "AI 灵犀"

def _count_line(board: list[list[int]], r: int, c: int, dr: int, dc: int, player: int) -> tuple[int, bool]:
    """Count consecutive stones and check if both ends are open."""
    count = 1
    open_ends = 0
    # Forward
    nr, nc = r + dr, c + dc
    while 0 <= nr < BOARD_SIZE and 0 <= nc < BOARD_SIZE and board[nr][nc] == player:
        count += 1
        nr += dr
        nc += dc
    if 0 <= nr < BOARD_SIZE and 0 <= nc < BOARD_SIZE and board[nr][nc] == EMPTY:
        open_ends += 1
    # Backward
    nr, nc = r - dr, c - dc
    while 0 <= nr < BOARD_SIZE and 0 <= nc < BOARD_SIZE and board[nr][nc] == player:
        count += 1
        nr -= dr
        nc -= dc
    if 0 <= nr < BOARD_SIZE and 0 <= nc < BOARD_SIZE and board[nr][nc] == EMPTY:
        open_ends += 1
    return count, open_ends >= 2


def _score_position(board: list[list[int]], r: int, c: int, player: int) -> int:
    """Score a single empty position for a given player (attack or defense)."""
    score = 0
    for dr, dc in DIRECTIONS:
        count, open_both = _count_line_if_placed(board, r, c, dr, dc, player)
        if count >= 5:
            score += 100000
        elif count == 4 and open_both:
            score += 10000
        elif count == 4:
            score += 1000
        elif count == 3 and open_both:
            score += 1000
        elif count == 3:
            score += 100
        elif count == 2 and open_both:
            score += 100
        elif count == 2:
            score += 10
    return score


def _count_line_if_placed(board: list[list[int]], r: int, c: int, dr: int, dc: int, player: int) -> tuple[int, bool]:
    """Simulate placing a stone at (r,c) and count the resulting line."""
    count = 1
    open_ends = 0
    # Forward
    nr, nc = r + dr, c + dc
    while 0 <= nr < BOARD_SIZE and 0 <= nc < BOARD_SIZE and board[nr][nc] == player:
        count += 1
        nr += dr
        nc += dc
    if 0 <= nr < BOARD_SIZE and 0 <= nc < BOARD_SIZE and board[nr][nc] == EMPTY:
        open_ends += 1
    # Backward
    nr, nc = r - dr, c - dc
    while 0 <= nr < BOARD_SIZE and 0 <= nc < BOARD_SIZE and board[nr][nc] == player:
        count += 1
        nr -= dr
        nc -= dc
    if 0 <= nr < BOARD_SIZE and 0 <= nc < BOARD_SIZE and board[nr][nc] == EMPTY:
        open_ends += 1
    return count, open_ends >= 2


def ai_choose_move(board: list[list[int]], ai_player: int) -> tuple[int, int]:
    """Choose the best move for AI using attack + defense scoring."""
    opponent = WHITE if ai_player == BLACK else BLACK
    candidates = []
    
    # If board is empty, play center
    total_stones = sum(1 for row in board for cell in row if cell != EMPTY)
    if total_stones == 0:
        return BOARD_SIZE // 2, BOARD_SIZE // 2
    if total_stones == 1:
        # Play near the first stone
        for r in range(BOARD_SIZE):
            for c in range(BOARD_SIZE):
                if board[r][c] != EMPTY:
                    offsets = [(0,1),(1,0),(1,1),(-1,1)]
                    random.shuffle(offsets)
                    for dr, dc in offsets:
                        nr, nc = r+dr, c+dc
                        if 0 <= nr < BOARD_SIZE and 0 <= nc < BOARD_SIZE and board[nr][nc] == EMPTY:
                            return nr, nc
    
    # Score all empty positions
    for r in range(BOARD_SIZE):
        for c in range(BOARD_SIZE):
            if board[r][c] != EMPTY:
                continue
            # Only consider positions near existing stones (within 2 cells)
            has_neighbor = False
            for dr in range(-2, 3):
                for dc in range(-2, 3):
                    if dr == 0 and dc == 0:
                        continue
                    nr, nc = r + dr, c + dc
                    if 0 <= nr < BOARD_SIZE and 0 <= nc < BOARD_SIZE and board[nr][nc] != EMPTY:
                        has_neighbor = True
                        break
                if has_neighbor:
                    break
            if not has_neighbor:
                continue
            
            attack_score = _score_position(board, r, c, ai_player)
            defense_score = _score_position(board, r, c, opponent)
            # Defense priority: block opponent threats slightly more aggressively
            total = attack_score * 1.0 + defense_score * 1.1
            candidates.append((total, r, c))
    
    if not candidates:
        # Fallback: any empty cell
        for r in range(BOARD_SIZE):
            for c in range(BOARD_SIZE):
                if board[r][c] == EMPTY:
                    return r, c
    
    # Sort by score descending, pick top with small randomness among ties
    candidates.sort(key=lambda x: -x[0])
    best_score = candidates[0][0]
    top_moves = [(r, c) for s, r, c in candidates if s >= best_score * 0.95]
    return random.choice(top_moves)
