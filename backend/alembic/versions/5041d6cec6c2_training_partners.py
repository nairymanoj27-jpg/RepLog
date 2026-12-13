"""training partners

Revision ID: 5041d6cec6c2
Revises: 98d4c925e22f
Create Date: 2026-12-13 15:29:41.552787
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = '5041d6cec6c2'
down_revision: Union[str, None] = '98d4c925e22f'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "training_partners",
        sa.Column("id", sa.UUID(), nullable=False),
        sa.Column("user_a_id", sa.UUID(), nullable=False),
        sa.Column("user_b_id", sa.UUID(), nullable=False),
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
        sa.CheckConstraint(
            "user_a_id <> user_b_id", name="ck_training_partners_distinct"
        ),
        sa.CheckConstraint("user_a_id < user_b_id", name="ck_training_partners_order"),
        sa.ForeignKeyConstraint(["user_a_id"], ["users.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["user_b_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("user_a_id", "user_b_id", name="uq_training_partners_pair"),
    )
    op.create_index(
        "ix_training_partners_user_a", "training_partners", ["user_a_id"], unique=False
    )
    op.create_index(
        "ix_training_partners_user_b", "training_partners", ["user_b_id"], unique=False
    )

    op.create_table(
        "invitation_codes",
        sa.Column("id", sa.UUID(), nullable=False),
        sa.Column("inviter_id", sa.UUID(), nullable=False),
        sa.Column("invitee_id", sa.UUID(), nullable=False),
        sa.Column("code", sa.String(length=32), nullable=False),
        sa.Column(
            "status", sa.String(length=16), server_default="pending", nullable=False
        ),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("responded_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.CheckConstraint(
            "status IN ('pending', 'accepted', 'rejected', 'expired', 'cancelled')",
            name="ck_invitations_status",
        ),
        sa.CheckConstraint(
            "inviter_id <> invitee_id", name="ck_invitations_distinct_users"
        ),
        sa.ForeignKeyConstraint(["invitee_id"], ["users.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["inviter_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("code"),
    )
    op.create_index(
        "ix_invitations_invitee_status",
        "invitation_codes",
        ["invitee_id", "status"],
        unique=False,
    )
    op.create_index(
        "ix_invitations_inviter_status",
        "invitation_codes",
        ["inviter_id", "status"],
        unique=False,
    )

    # One pending invitation per unordered pair, regardless of who invited whom.
    op.execute(
        """
        CREATE UNIQUE INDEX uq_invitation_pending_pair
        ON invitation_codes (
            LEAST(inviter_id, invitee_id),
            GREATEST(inviter_id, invitee_id)
        )
        WHERE status = 'pending'
        """
    )

    op.create_table(
        "sharing_preferences",
        sa.Column("id", sa.UUID(), nullable=False),
        sa.Column("training_partner_id", sa.UUID(), nullable=False),
        sa.Column("user_id", sa.UUID(), nullable=False),
        sa.Column(
            "comparison_enabled",
            sa.Boolean(),
            server_default="false",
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
        sa.ForeignKeyConstraint(
            ["training_partner_id"], ["training_partners.id"], ondelete="CASCADE"
        ),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint(
            "training_partner_id",
            "user_id",
            name="uq_sharing_preferences_partner_user",
        ),
    )
    op.create_index(
        "ix_sharing_preferences_user", "sharing_preferences", ["user_id"], unique=False
    )


def downgrade() -> None:
    op.drop_index("ix_sharing_preferences_user", table_name="sharing_preferences")
    op.drop_table("sharing_preferences")

    op.execute("DROP INDEX IF EXISTS uq_invitation_pending_pair")
    op.drop_index("ix_invitations_inviter_status", table_name="invitation_codes")
    op.drop_index("ix_invitations_invitee_status", table_name="invitation_codes")
    op.drop_table("invitation_codes")

    op.drop_index("ix_training_partners_user_b", table_name="training_partners")
    op.drop_index("ix_training_partners_user_a", table_name="training_partners")
    op.drop_table("training_partners")
