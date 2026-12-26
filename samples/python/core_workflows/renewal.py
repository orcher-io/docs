"""A payment that takes a month: content/guides/use-cases/financial-workflows/index.mdx."""

from datetime import timedelta

from orcher import TaskContext, WorkflowContext, task, workflow


@task(name="check_risk", retry=10)
async def check_risk(ctx: TaskContext, plan_id: str) -> int:
    # Ask your risk service. Return a score from 0 to 100.
    return 90 if plan_id.startswith("risky") else 10


@task(name="ask_risk_team", retry=10)
async def ask_risk_team(ctx: TaskContext, plan_id: str) -> None:
    # Open a case for the risk team, with a link to the plan.
    print(f"{plan_id}: please review")


@task(name="email_customer", retry=10)
async def email_customer(ctx: TaskContext, plan_id: str, text: str) -> None:
    # Send an email to the customer who owns the plan.
    print(f"{plan_id}: {text}")


# [start:charge]
@task(name="charge_plan", retry=10)
async def charge_plan(ctx: TaskContext, payment_id: str) -> bool:
    # Send the payment ID to the payment service as the idempotency key.
    # Return True if the card was charged, and False if it was declined.
    # If the service doesn't answer, raise an error. The task then runs again.
    declined = payment_id.startswith("no-money")
    print(f"{payment_id}: {'declined' if declined else 'charged'}")
    return not declined
# [end:charge]


@task(name="suspend_plan", retry=10)
async def suspend_plan(ctx: TaskContext, plan_id: str) -> None:
    print(f"{plan_id}: suspended")


@task(name="refund_plan", retry=10)
async def refund_plan(ctx: TaskContext, payment_id: str) -> None:
    # Refund by payment ID, so that a second try doesn't refund twice.
    print(f"{payment_id}: refunded")


# [start:renewal]
@workflow(name="renew_plan")
async def renew_plan(ctx: WorkflowContext, plan_id: str) -> str:
    # 1. A person looks at risky payments. No answer means no.
    if await ctx.execute_task(check_risk, plan_id=plan_id) > 80:
        await ctx.execute_task(ask_risk_team, plan_id=plan_id)
        try:
            approved = await ctx.wait_for_event_with_timeout("reviewed", timedelta(days=2))
        except TimeoutError:
            approved = False
        if not approved:
            return "refused"

    # 2. Charge the card. If it is declined, wait for a new card and try again.
    for attempt in (1, 2, 3):
        if attempt > 1:
            text = "Your card was declined. Please check it."
            await ctx.execute_task(email_customer, plan_id=plan_id, text=text)
            try:
                await ctx.wait_for_event_with_timeout("card_updated", timedelta(days=3))
            except TimeoutError:
                pass
        payment_id = f"{plan_id}-{attempt}"
        if await ctx.execute_task(charge_plan, payment_id=payment_id):
            break
    else:
        await ctx.execute_task(suspend_plan, plan_id=plan_id)
        return "suspended"
    await ctx.execute_task(email_customer, plan_id=plan_id, text="Thank you for your payment")

    # 3. The customer can ask for a refund for 30 days.
    try:
        await ctx.wait_for_event_with_timeout("refund", timedelta(days=30))
    except TimeoutError:
        return "paid"
    await ctx.execute_task(refund_plan, payment_id=payment_id)
    await ctx.execute_task(email_customer, plan_id=plan_id, text="Your money is on its way")
    return "refunded"
# [end:renewal]
