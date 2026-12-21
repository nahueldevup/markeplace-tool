"""Biblioteca y pipeline de imágenes

Revision ID: 0003_image_library
Revises: 0002_catalog_commercial
Create Date: 2026-12-18 03:17:15.613562
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0003_image_library"
down_revision: str | Sequence[str] | None = "0002_catalog_commercial"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "image_assets",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("original_filename", sa.String(length=255), nullable=False),
        sa.Column("original_path", sa.String(length=500), nullable=False),
        sa.Column("processed_path", sa.String(length=500), nullable=False),
        sa.Column("thumbnail_path", sa.String(length=500), nullable=False),
        sa.Column("original_format", sa.String(length=20), nullable=False),
        sa.Column("processed_format", sa.String(length=20), nullable=False),
        sa.Column("mime_type_original", sa.String(length=100), nullable=False),
        sa.Column("mime_type_processed", sa.String(length=100), nullable=False),
        sa.Column("original_size_bytes", sa.Integer(), nullable=False),
        sa.Column("processed_size_bytes", sa.Integer(), nullable=False),
        sa.Column("thumbnail_size_bytes", sa.Integer(), nullable=False),
        sa.Column("width", sa.Integer(), nullable=False),
        sa.Column("height", sa.Integer(), nullable=False),
        sa.Column("exif_orientation", sa.Integer(), nullable=True),
        sa.Column("orientation_corrected", sa.Boolean(), server_default="false", nullable=False),
        sa.Column("original_sha256", sa.String(length=64), nullable=False),
        sa.Column("processed_sha256", sa.String(length=64), nullable=False),
        sa.Column("perceptual_hash", sa.String(length=16), nullable=False),
        sa.Column("pipeline_version", sa.String(length=20), server_default="1.0", nullable=False),
        sa.Column(
            "quality_report",
            sa.JSON().with_variant(postgresql.JSONB(astext_type=sa.Text()), "postgresql"),
            nullable=False,
        ),
        sa.Column(
            "metadata_report",
            sa.JSON().with_variant(postgresql.JSONB(astext_type=sa.Text()), "postgresql"),
            nullable=False,
        ),
        sa.Column(
            "warnings",
            sa.JSON().with_variant(postgresql.JSONB(astext_type=sa.Text()), "postgresql"),
            nullable=False,
        ),
        sa.Column("has_warnings", sa.Boolean(), server_default="false", nullable=False),
        sa.Column("is_active", sa.Boolean(), server_default="true", nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_image_assets")),
    )
    op.create_index(
        op.f("ix_image_assets_has_warnings"), "image_assets", ["has_warnings"], unique=False
    )
    op.create_index(op.f("ix_image_assets_is_active"), "image_assets", ["is_active"], unique=False)
    op.create_index(
        op.f("ix_image_assets_original_sha256"),
        "image_assets",
        ["original_sha256"],
        unique=False,
    )
    op.create_index(
        op.f("ix_image_assets_perceptual_hash"),
        "image_assets",
        ["perceptual_hash"],
        unique=False,
    )


def downgrade() -> None:
    op.drop_index(op.f("ix_image_assets_perceptual_hash"), table_name="image_assets")
    op.drop_index(op.f("ix_image_assets_original_sha256"), table_name="image_assets")
    op.drop_index(op.f("ix_image_assets_is_active"), table_name="image_assets")
    op.drop_index(op.f("ix_image_assets_has_warnings"), table_name="image_assets")
    op.drop_table("image_assets")
