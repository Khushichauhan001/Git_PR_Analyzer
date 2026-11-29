"""create pr_analyses (baseline: schema before branch analysis)

Revision ID: 0001
Revises:
"""
from alembic import op
import sqlalchemy as sa

revision = "0001"
down_revision = None
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "pr_analyses",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("pr_url", sa.String(500), nullable=False),
        sa.Column("owner", sa.String(255), nullable=False),
        sa.Column("repo", sa.String(255), nullable=False),
        sa.Column("pr_number", sa.Integer(), nullable=False),
        sa.Column("label", sa.String(32), nullable=False),
        sa.Column("severity", sa.String(16), nullable=False),
        sa.Column("confidence", sa.Float(), nullable=False),
        sa.Column("explanation", sa.Text(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_pr_analyses_pr_url", "pr_analyses", ["pr_url"])
    op.create_index("ix_pr_analyses_severity", "pr_analyses", ["severity"])
    op.create_index("ix_pr_analyses_created_at", "pr_analyses", ["created_at"])


def downgrade():
    op.drop_table("pr_analyses")
