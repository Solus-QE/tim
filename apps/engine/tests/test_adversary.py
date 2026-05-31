"""Tests for adversarial resilience — the execution-cost adversary.

No DB (runs in the Postgres-less engine CI job). We build a DNA from synthetic
trades, regimes from the custom-path builder, and exercise:

  - simulate(adversary=None) is byte-identical to the old baseline (no-op),
  - the adversary only ever subtracts (adversarial return <= baseline),
  - the resilience score is present iff there's a meaningful edge to tax,
  - a stronger adversary taxes at least as much, and the result is deterministic.
"""

from __future__ import annotations

from datetime import UTC, datetime, timedelta
from decimal import Decimal

from engine.stress import (
    DEFAULT_ADVERSARY,
    AdversaryProfile,
    assess_resilience,
    build_custom_path,
    canonical_custom_spec,
    derive_dna,
    simulate,
)
from engine.stress.adversary import MIN_EDGE_FOR_SCORE
from engine.verification import GENESIS_HASH, Trade, TradeSide, build_chain


def _trades(*, winning: bool = True, n: int = 10) -> list[Trade]:
    base = datetime(2024, 1, 2, 15, 30, tzinfo=UTC)
    out: list[Trade] = []
    factor = Decimal("1.02") if winning else Decimal("0.98")
    for i in range(n):
        buy = Decimal(100 + i).quantize(Decimal("0.01"))
        sell = (buy * factor).quantize(Decimal("0.01"))
        out.append(
            Trade(
                instrument="AAPL",
                side=TradeSide("buy"),
                qty=Decimal("10"),
                price=buy,
                executed_at=base + timedelta(days=i * 3),
                alpaca_exec_id=f"e{i}",
                alpaca_account="PA1",
            )
        )
        out.append(
            Trade(
                instrument="AAPL",
                side=TradeSide("sell"),
                qty=Decimal("10"),
                price=sell,
                executed_at=base + timedelta(days=i * 3 + 1),
                alpaca_exec_id=f"x{i}",
                alpaca_account="PA1",
            )
        )
    return out


def _dna(*, winning: bool = True):
    t = _trades(winning=winning)
    return derive_dna(t, "demo", build_chain(t, prev_root=GENESIS_HASH).root)


def _bull():
    return build_custom_path(canonical_custom_spec(mu=0.4, sigma=0.16, days=252))


def test_no_adversary_matches_baseline() -> None:
    dna, path = _dna(), _bull()
    a = simulate(dna, path)
    b = simulate(dna, path, adversary=None)
    assert a.equity_curve == b.equity_curve
    assert a.total_return == b.total_return


def test_adversary_only_subtracts() -> None:
    dna, path = _dna(), _bull()
    base = simulate(dna, path)
    adv = simulate(dna, path, adversary=DEFAULT_ADVERSARY)
    # The adversary adds cost on the policy's fills — it can only tax, never add.
    assert adv.total_return <= base.total_return


def test_resilience_profitable_regime() -> None:
    r = assess_resilience(_dna(), _bull())
    assert r.baseline_return > 0
    assert r.fill_count > 0
    assert r.cost_drag > 0  # the adversary actually bit
    assert r.adversarial_return <= r.baseline_return
    assert r.resilience_score is not None
    assert 0 <= r.resilience_score <= 100
    assert len(r.baseline_curve) == len(r.adversarial_curve) == _bull().days + 1
    assert "resilience" in r.narrative.lower()
    assert "not investment advice" in r.narrative.lower()


def test_resilience_score_contract() -> None:
    # The score is present iff there's a meaningful edge to tax. Check the
    # invariant across profitable and unprofitable strategies and regimes.
    specs = (
        canonical_custom_spec(mu=0.4, sigma=0.16, days=252),
        canonical_custom_spec(mu=-0.6, sigma=0.5, days=220, shocks=[(20, -0.22)]),
    )
    for winning in (True, False):
        dna = _dna(winning=winning)
        for spec in specs:
            r = assess_resilience(dna, build_custom_path(spec))
            has_edge = r.baseline_return >= MIN_EDGE_FOR_SCORE
            assert (r.resilience_score is not None) == has_edge
            if r.resilience_score is not None:
                assert 0 <= r.resilience_score <= 100


def test_stronger_adversary_taxes_more() -> None:
    dna, path = _dna(), _bull()
    mild = assess_resilience(dna, path, AdversaryProfile(fill_bps=0.0010, stop_penalty=2.0))
    harsh = assess_resilience(dna, path, AdversaryProfile(fill_bps=0.0040, stop_penalty=4.0))
    assert harsh.adversarial_return <= mild.adversarial_return
    assert harsh.cost_drag >= mild.cost_drag


def test_resilience_is_deterministic() -> None:
    dna, path = _dna(), _bull()
    assert assess_resilience(dna, path).to_dict() == assess_resilience(dna, path).to_dict()
