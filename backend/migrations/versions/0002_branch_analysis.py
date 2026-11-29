"""support branch analyses (source, branch, base_branch; pr_number optional)

Revision ID: 0002
Revises: 0001
"""
from alembic import op
import sqlalchemy as sa

revision = "0002"
down_revision = "0001"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("pr_analyses", sa.Column("source", sa.String(16), nullable=False, server_default="pr"))
    op.add_column("pr_analyses", sa.Column("branch", sa.String(255), nullable=True))
    op.add_column("pr_analyses", sa.Column("base_branch", sa.String(255), nullable=True))
    op.alter_column("pr_analyses", "pr_number", existing_type=sa.Integer(), nullable=True)
    op.create_index("ix_pr_analyses_source", "pr_analyses", ["source"])


def downgrade():
    op.drop_index("ix_pr_analyses_source", table_name="pr_analyses")
    op.execute("DELETE FROM pr_analyses WHERE pr_number IS NULL")
    op.alter_column("pr_analyses", "pr_number", existing_type=sa.Integer(), nullable=False)
    op.drop_column("pr_analyses", "base_branch")
    op.drop_column("pr_analyses", "branch")
    op.drop_column("pr_analyses", "source")
