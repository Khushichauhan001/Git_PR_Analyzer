"""record whether an explanation came from Phi-2 or the diff scan

Revision ID: 0004
Revises: 0003
"""
from alembic import op
import sqlalchemy as sa

revision = "0004"
down_revision = "0003"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("pr_analyses", sa.Column("explanation_source", sa.String(16), nullable=True))


def downgrade():
    op.drop_column("pr_analyses", "explanation_source")
