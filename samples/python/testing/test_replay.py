"""Replaying open runs: content/guides/sdk/python/testing.mdx. Run with pytest."""

# [start:replay]
import pytest

import recall  # noqa: F401  (registers the workflows)
from orcher.testing import replay_histories


@pytest.mark.asyncio
async def test_open_runs_still_replay() -> None:
    report = await replay_histories("histories")
    report.assert_replays()
# [end:replay]
