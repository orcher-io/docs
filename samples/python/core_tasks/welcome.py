"""The first task a reader writes: content/guides/core/tasks/getting-started.mdx."""

# [start:define]
from orcher import TaskContext, WorkflowContext, task, workflow


class InvalidEmail(Exception):
    non_retryable = True


@task(name="send_welcome", retry=5, timeout=30.0)
async def send_welcome(ctx: TaskContext, user_id: str, email: str) -> str:
    if "@" not in email:
        # Trying again can't fix this, so the task fails at once.
        raise InvalidEmail("not an email address")

    # The same on every attempt, so the provider can ignore a repeat.
    key = f"{ctx.info.workflow_id}:{ctx.task_id}"

    # Call your email provider here, and pass it the key.
    print(f"welcome sent to {email} ({key})")
    return f"msg_{user_id}"
# [end:define]


# [start:call]
@workflow(name="sign_up")
async def sign_up(ctx: WorkflowContext, user_id: str, email: str) -> str:
    message_id = await ctx.execute_task(send_welcome, user_id=user_id, email=email)
    return str(message_id)
# [end:call]
