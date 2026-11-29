"""PR metadata (title, author, line counts) and reviewer feedback

Revision ID: 0003
Revises: 0002
"""
from alembic import op
import sqlalchemy as sa

revision = "0003"
down_revision = "0002"
branch_labels = None
depends_on = None

COLUMNS = [
    sa.Column("title", sa.String(500), nullable=True),
    sa.Column("author", sa.String(255), nullable=True),
    sa.Column("files_changed", sa.Integer(), nullable=True),
    sa.Column("additions", sa.Integer(), nullable=True),
    sa.Column("deletions", sa.Integer(), nullable=True),
    sa.Column("feedback", sa.String(16), nullable=True),
    sa.Column("feedback_at", sa.DateTime(timezone=True), nullable=True),
]


def upgrade():
    for column in COLUMNS:
        op.add_column("pr_analyses", column)


def downgrade():
    for column in reversed(COLUMNS):
        op.drop_column("pr_analyses", column.name)
