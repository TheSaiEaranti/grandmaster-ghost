"""
~30 scalar features extracted per player, later embedded into a 256-dim vector.

Feature groups (indices):
  0–4    opening diversity (entropy, top-3 ECO share)
  5–11   eval loss by phase (mean/std opening, middlegame, endgame)
  12–17  blunder/mistake/inaccuracy rates by phase
  18–21  time-pressure behaviour (avg clock%, moves in <10s)
  22–25  tactical patterns (sacrifices, exchanges, pawn structure)
  26–29  endgame technique (conversion rate, K+P accuracy)
"""

from dataclasses import dataclass, field


FEATURE_DIM = 30


@dataclass
class PlayerFeatures:
    opening_entropy: float = 0.0
    top1_eco_share: float = 0.0
    top3_eco_share: float = 0.0

    mean_eval_loss_opening: float = 0.0
    std_eval_loss_opening: float = 0.0
    mean_eval_loss_middlegame: float = 0.0
    std_eval_loss_middlegame: float = 0.0
    mean_eval_loss_endgame: float = 0.0

    blunder_rate_opening: float = 0.0
    blunder_rate_middlegame: float = 0.0
    blunder_rate_endgame: float = 0.0
    mistake_rate_overall: float = 0.0
    inaccuracy_rate_overall: float = 0.0

    avg_clock_pct_at_move: float = 0.0
    time_pressure_move_rate: float = 0.0  # fraction of moves made with <10s on clock
    flagging_loss_rate: float = 0.0

    sacrifice_rate: float = 0.0
    exchange_rate: float = 0.0
    pawn_advance_rate: float = 0.0
    pawn_chain_score: float = 0.0

    endgame_win_conversion_rate: float = 0.0
    endgame_accuracy: float = 0.0

    aggression_score: float = 0.0        # composite: attacks, king-side play
    complexity_preference: float = 0.0   # prefers sharp vs quiet positions

    total_games_analyzed: int = 0

    def to_list(self) -> list[float]:
        return [
            self.opening_entropy,
            self.top1_eco_share,
            self.top3_eco_share,
            self.mean_eval_loss_opening,
            self.std_eval_loss_opening,
            self.mean_eval_loss_middlegame,
            self.std_eval_loss_middlegame,
            self.mean_eval_loss_endgame,
            self.blunder_rate_opening,
            self.blunder_rate_middlegame,
            self.blunder_rate_endgame,
            self.mistake_rate_overall,
            self.inaccuracy_rate_overall,
            self.avg_clock_pct_at_move,
            self.time_pressure_move_rate,
            self.flagging_loss_rate,
            self.sacrifice_rate,
            self.exchange_rate,
            self.pawn_advance_rate,
            self.pawn_chain_score,
            self.endgame_win_conversion_rate,
            self.endgame_accuracy,
            self.aggression_score,
            self.complexity_preference,
            float(self.total_games_analyzed),
        ]
