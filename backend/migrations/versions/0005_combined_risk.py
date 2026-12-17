"""store how the final severity was decided (CodeBERT + diff scan)

Revision ID: 0005
Revises: 0004
"""
from alembic import op
import sqlalchemy as sa

revision = "0005"
down_revision = "0004"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("pr_analyses", sa.Column("model_severity", sa.String(16), nullable=True))
    op.add_column("pr_analyses", sa.Column("scan_severity", sa.String(16), nullable=True))
    op.add_column("pr_analyses", sa.Column("severity_source", sa.String(16), nullable=True))
    op.add_column("pr_analyses", sa.Column("scan_findings", sa.Text(), nullable=True))


def downgrade():
    op.drop_column("pr_analyses", "scan_findings")
    op.drop_column("pr_analyses", "severity_source")
    op.drop_column("pr_analyses", "scan_severity")
    op.drop_column("pr_analyses", "model_severity")
