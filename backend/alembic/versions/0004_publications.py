"""Publicaciones, versiones y asignación de imágenes

Revision ID: 0004_publications
Revises: 0003_image_library
Create Date: 2026-12-18 04:05:00.000000
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0004_publications"
down_revision: str | Sequence[str] | None = "0003_image_library"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "publications",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("name", sa.String(length=200), nullable=False),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column("status", sa.String(length=40), server_default="borrador", nullable=False),
        sa.Column("category_id", sa.Integer(), nullable=True),
        sa.Column("product_id", sa.Integer(), nullable=True),
        sa.Column("condition", sa.String(length=120), nullable=True),
        sa.Column("delivery", sa.String(length=255), nullable=True),
        sa.Column("pickup", sa.String(length=255), nullable=True),
        sa.Column("payment", sa.String(length=120), nullable=True),
        sa.Column(
            "tags",
            sa.JSON().with_variant(postgresql.JSONB(astext_type=sa.Text()), "postgresql"),
            nullable=False,
        ),
        sa.Column(
            "seller_ids",
            sa.JSON().with_variant(postgresql.JSONB(astext_type=sa.Text()), "postgresql"),
            nullable=False,
        ),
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
        sa.ForeignKeyConstraint(["category_id"], ["categories.id"], ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["product_id"], ["products.id"], ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_publications")),
    )
    op.create_index(
        op.f("ix_publications_category_id"), "publications", ["category_id"], unique=False
    )
    op.create_index(
        op.f("ix_publications_product_id"), "publications", ["product_id"], unique=False
    )
    op.create_index(op.f("ix_publications_name"), "publications", ["name"], unique=False)
    op.create_index(op.f("ix_publications_status"), "publications", ["status"], unique=False)

    op.create_table(
        "publication_versions",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("publication_id", sa.Integer(), nullable=False),
        sa.Column("version_number", sa.Integer(), nullable=False),
        sa.Column(
            "data",
            sa.JSON().with_variant(postgresql.JSONB(astext_type=sa.Text()), "postgresql"),
            nullable=False,
        ),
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
        sa.ForeignKeyConstraint(["publication_id"], ["publications.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_publication_versions")),
    )
    op.create_index(
        op.f("ix_publication_versions_publication_id"),
        "publication_versions",
        ["publication_id"],
        unique=False,
    )

    op.create_table(
        "publication_images",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("publication_id", sa.Integer(), nullable=False),
        sa.Column("image_id", sa.Integer(), nullable=False),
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
        sa.ForeignKeyConstraint(["publication_id"], ["publications.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["image_id"], ["image_assets.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_publication_images")),
    )
    op.create_index(
        op.f("ix_publication_images_publication_id"),
        "publication_images",
        ["publication_id"],
        unique=False,
    )
    op.create_index(
        op.f("ix_publication_images_image_id"),
        "publication_images",
        ["image_id"],
        unique=False,
    )
    op.create_unique_constraint(
        op.f("uq_publication_image"), "publication_images", ["publication_id", "image_id"]
    )


def downgrade() -> None:
    op.drop_constraint(op.f("uq_publication_image"), "publication_images", type_="unique")
    op.drop_index(op.f("ix_publication_images_image_id"), table_name="publication_images")
    op.drop_index(op.f("ix_publication_images_publication_id"), table_name="publication_images")
    op.drop_table("publication_images")
    op.drop_index(op.f("ix_publication_versions_publication_id"), table_name="publication_versions")
    op.drop_table("publication_versions")
    op.drop_index(op.f("ix_publications_status"), table_name="publications")
    op.drop_index(op.f("ix_publications_name"), table_name="publications")
    op.drop_index(op.f("ix_publications_product_id"), table_name="publications")
    op.drop_index(op.f("ix_publications_category_id"), table_name="publications")
    op.drop_table("publications")
