"""One insurance claim, three kinds of machines: content/guides/operations/queue/index.mdx."""

import os

from orcher import TaskContext, Worker, WorkflowContext, task, workflow


@task(name="read_photos", retry=5)
async def read_photos(ctx: TaskContext, claim_id: str) -> int:
    # Run your model on the photos here.
    print(f"{claim_id}: photos read")
    return 120_000


@task(name="send_payment", retry=10)
async def send_payment(ctx: TaskContext, claim_id: str, cents: int) -> None:
    # Call the bank here, with the claim ID as the idempotency key.
    print(f"{claim_id}: paid {cents}")


@task(name="write_letter", retry=10)
async def write_letter(ctx: TaskContext, claim_id: str) -> None:
    print(f"{claim_id}: letter sent")


# [start:claim]
@workflow(name="settle_claim")
async def settle_claim(ctx: WorkflowContext, claim_id: str) -> None:
    # 1. Machines with a graphics card look at the photos.
    cents = await ctx.execute_child_workflow(
        "estimate_damage", args=(claim_id,)
    ).task_queue("gpu")

    # 2. Only the machines in the payments network can reach the bank.
    await ctx.execute_child_workflow(
        "pay_claim", args=(claim_id, cents)
    ).task_queue("payments")

    # 3. A task runs on the queue of its own workflow, here "claims".
    await ctx.execute_task(write_letter, claim_id=claim_id)


@workflow(name="estimate_damage")
async def estimate_damage(ctx: WorkflowContext, claim_id: str) -> int:
    return int(await ctx.execute_task(read_photos, claim_id=claim_id))


@workflow(name="pay_claim")
async def pay_claim(ctx: WorkflowContext, claim_id: str, cents: int) -> None:
    await ctx.execute_task(send_payment, claim_id=claim_id, cents=cents)
# [end:claim]


# [start:worker]
async def run_worker() -> None:
    # The same program runs everywhere. Its settings say which work it takes.
    worker = (
        Worker.builder()
        .server_url("http://localhost:50051")
        .task_queue(os.environ.get("TASK_QUEUE", "claims"))
        .max_concurrent_tasks(int(os.environ.get("MAX_TASKS", "100")))
        .build()
    )
    await worker.run()
# [end:worker]
