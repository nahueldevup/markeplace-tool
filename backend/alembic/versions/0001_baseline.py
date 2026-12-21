"""Línea base del esquema (sin tablas de dominio todavía).

Revision ID: 0001_baseline
Revises:
Create Date: 2026-12-18
"""

from collections.abc import Sequence

revision: str = "0001_baseline"
down_revision: str | Sequence[str] | None = None
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    pass


def downgrade() -> None:
    pass
