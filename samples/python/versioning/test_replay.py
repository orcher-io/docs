"""Replays open runs against the workflow code: content/guides/core/journaling/versioning.mdx.
Run with pytest."""

# [start:replay]
import pytest

from orcher.testing import replay_histories

import checkout  # noqa: F401  (importing registers the workflows to replay)


# Replays every run saved by `orcher workflow export --out histories`
# against the workflows imported above. No engine is needed.
@pytest.mark.asyncio
async def test_open_runs_replay_on_this_code() -> None:
    report = await replay_histories("histories")
    report.assert_replays()
# [end:replay]
