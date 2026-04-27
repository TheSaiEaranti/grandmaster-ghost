"""
Computes a PlayerFeatures object from a list of analyzed Position rows,
then projects it to a 256-dim float vector via learned or fixed projection.
"""

import numpy as np

from app.fingerprint.features import FEATURE_DIM, PlayerFeatures

# Fixed random projection (256 × 30) — replace with trained weights in Week 3
_rng = np.random.default_rng(42)
_PROJECTION: np.ndarray = _rng.standard_normal((256, FEATURE_DIM)).astype(np.float32)


def features_to_vector(features: PlayerFeatures) -> list[float]:
    raw_list = features.to_list()
    # Pad to FEATURE_DIM if the dataclass has fewer fields than the projection expects
    while len(raw_list) < FEATURE_DIM:
        raw_list.append(0.0)
    raw = np.array(raw_list[:FEATURE_DIM], dtype=np.float32)
    # L2-normalise raw features before projection
    norm = np.linalg.norm(raw)
    if norm > 0:
        raw = raw / norm
    projected = _PROJECTION @ raw
    proj_norm = np.linalg.norm(projected)
    if proj_norm > 0:
        projected = projected / proj_norm
    return projected.tolist()


def extract_features_from_positions(positions: list[dict]) -> PlayerFeatures:
    # TODO: Week 3 — compute all ~30 features from analyzed position rows
    return PlayerFeatures(total_games_analyzed=len(positions))
