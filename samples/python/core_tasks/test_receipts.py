"""Tests for receipts.py. Run with pytest."""

# [start:logic]
from receipts import receipt_text


def test_shows_the_amount_in_dollars() -> None:
    assert receipt_text("Maria", 1205) == "Thanks, Maria. You paid $12.05."
# [end:logic]


# [start:workflow]
import pytest

from orcher.testing import TestWorkflowEnvironment
from receipts import finish_order


@pytest.mark.asyncio
async def test_returns_the_message_id() -> None:
    env = TestWorkflowEnvironment()
    env.mock_task("send_receipt").returns("msg_test")

    result = await env.execute_workflow(finish_order, {"name": "Maria", "cents": 1205})

    assert result == "done, msg_test"
    env.assert_task_called_with("send_receipt", {"name": "Maria", "cents": 1205})
# [end:workflow]
