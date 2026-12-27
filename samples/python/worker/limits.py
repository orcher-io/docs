"""Limits on a busy worker: content/guides/sdk/python/worker.mdx."""

from orcher import Worker


def build_worker() -> Worker:
    # [start:limits]
    worker = (
        Worker.builder()
        .server_url("http://localhost:50051")
        .task_queue("scans")
        .max_concurrent_tasks(20)
        # Take no new work above 3 GiB of memory or 90% of the machine's CPU.
        .pressure_limits(max_memory_bytes=3 * 1024**3, max_cpu=0.9)
        .build()
    )
    # [end:limits]
    return worker
