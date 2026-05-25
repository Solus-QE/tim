"""Performance analytics over a trader's verified trade history."""

from .performance import PerformanceMetrics, compute_metrics, equity_curve

__all__ = ["PerformanceMetrics", "compute_metrics", "equity_curve"]
