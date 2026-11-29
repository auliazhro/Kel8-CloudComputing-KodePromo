"""Enforce one redemption per voucher/user and per order."""

from alembic import op
import sqlalchemy as sa


revision = "b621cb767a04"
down_revision = "839b48d1c9d8"
branch_labels = None
depends_on = None


def upgrade():
    if op.get_context().as_sql:
        raise RuntimeError("Run this migration online so it can check historical redemptions.")

    redemptions = sa.table("redemptions", sa.column("voucher_id"), sa.column("user_id"))
    duplicate_pairs = (
        sa.select(redemptions.c.voucher_id, redemptions.c.user_id)
        .group_by(redemptions.c.voucher_id, redemptions.c.user_id)
        .having(sa.func.count() > 1)
        .subquery()
    )
    count = op.get_bind().scalar(sa.select(sa.func.count()).select_from(duplicate_pairs))
    if count:
        raise RuntimeError(
            f"Found {count} duplicate voucher/user pair(s) in redemptions. "
            "Resolve them explicitly before retrying. No migration changes were made."
        )

    # Historical redemptions have no known order ID. Preserve them as NULL.
    with op.batch_alter_table("redemptions") as batch:
        batch.create_unique_constraint("uq_redemptions_voucher_user", ["voucher_id", "user_id"])
        batch.add_column(sa.Column("order_id", sa.String(100), nullable=True))
        batch.create_unique_constraint("uq_redemptions_order_id", ["order_id"])


def downgrade():
    with op.batch_alter_table("redemptions") as batch:
        batch.drop_constraint("uq_redemptions_order_id", type_="unique")
        batch.drop_constraint("uq_redemptions_voucher_user", type_="unique")
        batch.drop_column("order_id")
