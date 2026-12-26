"""A task whose log lines can be found by workflow ID: content/guides/observability/logging."""

from orcher import TaskContext, task


class Payments:
    """Stands in for the client of the payment service."""

    async def refund(self, cents: int, key: str, request_id: str) -> str:
        print(f"X-Request-Id: {request_id}, refund {cents} with key {key}")
        return f"re_{key}"


payments = Payments()


# [start:log]
@task(name="refund_customer", retry=5)
async def refund_customer(ctx: TaskContext, order_id: str, cents: int) -> str:
    # This logger adds workflow_id, task_id, task_type and attempt to each record.
    log = ctx.logger
    log.info("asking for the refund, cents=%d run_id=%s", cents, ctx.info.run_id)

    # The payment service gets the workflow ID too, and logs it.
    refund_id = await payments.refund(
        cents, key=f"refund-{order_id}", request_id=ctx.info.workflow_id
    )

    log.info("refund accepted, refund_id=%s", refund_id)
    return refund_id
# [end:log]


# [start:setup]
import json
import logging


class JsonLines(logging.Formatter):
    FIELDS = ("workflow_id", "task_id", "task_type", "attempt")

    def format(self, record: logging.LogRecord) -> str:
        line = {
            "timestamp": self.formatTime(record),
            "level": record.levelname,
            "message": record.getMessage(),
        }
        line |= {name: getattr(record, name) for name in self.FIELDS if hasattr(record, name)}
        if record.exc_info:
            line["error"] = self.formatException(record.exc_info)
        return json.dumps(line)


def log_as_json() -> None:
    """Call this once, before the worker starts."""
    handler = logging.StreamHandler()
    handler.setFormatter(JsonLines())
    logging.basicConfig(level=logging.INFO, handlers=[handler])
# [end:setup]
