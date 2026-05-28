"""Stress Lab (Phase 5a) — behavioral simulation of verified strategies.

This module is read-only with respect to the hash chain. It reads a
trader's verified trades, distills them into a behavior fingerprint
(StrategyDNA), and projects what that strategy would do under regimes
the trader hasn't traded through. The chain is sacrosanct; the lab
never writes to it.

The user surface is a tab on every trader profile: pick a regime
(2008 GFC, COVID flash crash, 1995-99 bull, etc.), see a distributional
fan chart of simulated outcomes, plus a plain-English summary.

Specced in detail at docs/roadmap.md "Phase 5 - Stress Lab".
"""

from engine.stress.dna import StrategyDNA, derive_dna
from engine.stress.simulator import SimulationResult, simulate

__all__ = ["StrategyDNA", "derive_dna", "SimulationResult", "simulate"]
