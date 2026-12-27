"""Tests for content/guides/sdk/python/testing.mdx. Run with pytest."""

# [start:setup]
import asyncio

import pytest

from orcher.errors import ErrorCode, TaskError
from orcher.testing import TestWorkflowEnvironment, TestWorkflowOptions

from recall import recall

BATCH = {"batch": "B-207", "shops": ["Bergen", "Oslo"]}
RUN = TestWorkflowOptions(workflow_id="recall-B-207")
DAY_MS = 24 * 60 * 60 * 1000


@pytest.fixture
def env() -> TestWorkflowEnvironment:
    env = TestWorkflowEnvironment()
    env.mock_task("stop_sales").returns(None)
    env.mock_task("order_lab_test").returns("lab-1")
    env.mock_task("call_shop").returns_sequence([40, 25])
    return env


async def start(env: TestWorkflowEnvironment) -> asyncio.Task[str]:
    """Starts the recall, and returns once it waits for something."""
    return await env.start_workflow(recall, BATCH, RUN)  # type: ignore[arg-type]
# [end:setup]


# [start:event]
@pytest.mark.asyncio
async def test_a_safe_batch_is_not_recalled(env: TestWorkflowEnvironment) -> None:
    run = await start(env)
    assert await env.query_workflow("recall-B-207", "status") == "waiting for the laboratory"

    await env.advance_time(2 * DAY_MS)
    await env.send_event("recall-B-207", "lab_result", True)

    assert await run == "nothing found"
    env.assert_task_called("stop_sales", times=1)
    env.assert_task_not_called("call_shop")
# [end:event]


# [start:deadline]
@pytest.mark.asyncio
async def test_no_answer_means_recall(env: TestWorkflowEnvironment) -> None:
    run = await start(env)
    await env.advance_time(3 * DAY_MS)

    assert await run == "65 jars back"
    env.assert_task_called_with("call_shop", {"batch": "B-207", "shop": "Bergen"})
# [end:deadline]


# [start:failure]
@pytest.mark.asyncio
async def test_a_laboratory_that_is_down_means_recall(env: TestWorkflowEnvironment) -> None:
    error = TaskError(ErrorCode.TASK_EXECUTION_FAILED, "the laboratory does not answer")
    env.mock_task("order_lab_test").throws(error)

    assert await env.execute_workflow(recall, BATCH) == "65 jars back"
# [end:failure]
