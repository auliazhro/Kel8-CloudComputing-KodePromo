from pathlib import Path

import pytest
from alembic.migration import MigrationContext
from alembic.operations import Operations
from alembic.script import ScriptDirectory
from sqlalchemy import create_engine, inspect, text


@pytest.mark.parametrize("users", [("user-1", "user-2"), ("user-1", "user-1")])
def test_migration_preserves_legacy_redemptions(users):
    scripts = ScriptDirectory(str(Path(__file__).resolve().parents[1] / "alembic"))
    initial = scripts.get_revision("839b48d1c9d8").module
    migration = scripts.get_revision("b621cb767a04").module
    engine = create_engine("sqlite://")
    with engine.begin() as connection:
        with Operations.context(MigrationContext.configure(connection)):
            initial.upgrade()
            connection.execute(
                text(
                    "INSERT INTO redemptions "
                    "(id, voucher_id, user_id, order_amount, discount_amount, redeemed_at) "
                    "VALUES (:id, 1, :user, 100, 15, CURRENT_TIMESTAMP)"
                ),
                [{"id": row_id, "user": user} for row_id, user in enumerate(users, 1)],
            )
            if users[0] == users[1]:
                with pytest.raises(RuntimeError, match="1 duplicate voucher/user pair"):
                    migration.upgrade()
                assert "order_id" not in {
                    column["name"] for column in inspect(connection).get_columns("redemptions")
                }
            else:
                migration.upgrade()
                assert connection.execute(
                    text("SELECT order_id FROM redemptions ORDER BY id")
                ).scalars().all() == [None, None]
                assert {
                    tuple(constraint["column_names"])
                    for constraint in inspect(connection).get_unique_constraints("redemptions")
                } == {("voucher_id", "user_id"), ("order_id",)}
            assert connection.execute(
                text("SELECT user_id FROM redemptions ORDER BY id")
            ).scalars().all() == list(users)
    engine.dispose()
