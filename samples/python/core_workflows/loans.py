"""A process that takes weeks: content/guides/patterns/long-running/index.mdx."""

from datetime import timedelta

from orcher import TaskContext, WorkflowContext, task, workflow


@task(name="tell", retry=20)
async def tell(ctx: TaskContext, to: str, text: str) -> None:
    # Send an email, or a message in your office chat.
    print(f"to the {to}: {text}")


@task(name="check_credit", retry=20)
async def check_credit(ctx: TaskContext, documents: str) -> int:
    # Ask the credit agency. Return the score.
    print(f"credit checked with {documents}")
    return 712


@task(name="pay_out", retry=20)
async def pay_out(ctx: TaskContext, loan_id: str) -> None:
    # Tell the bank to send the money. Use the loan ID as the payment reference,
    # so that a second try doesn't pay twice.
    print(f"loan {loan_id} paid out")


# [start:loan]
@workflow(name="business_loan")
async def business_loan(ctx: WorkflowContext, loan_id: str) -> str:
    # 1. Ask for the documents, and remind the customer every 5 days.
    for text in ("Send us your documents", "We still need them", "Last reminder"):
        await ctx.execute_task(tell, to="customer", text=text)
        try:
            documents = await ctx.wait_for_event_with_timeout("documents", timedelta(days=5))
            break
        except TimeoutError:
            pass
    else:
        return "no documents"

    # 2. Check the credit, and let a person decide. After 2 days, ask the manager.
    score = await ctx.execute_task(check_credit, documents=documents)
    approved = False
    for person in ("loan officer", "manager"):
        question = f"Loan {loan_id}, score {score}. Do we approve it?"
        await ctx.execute_task(tell, to=person, text=question)
        try:
            approved = await ctx.wait_for_event_with_timeout("decision", timedelta(days=2))
            break
        except TimeoutError:
            pass
    if not approved:
        await ctx.execute_task(tell, to="customer", text="We can't offer a loan")
        return "declined"

    # 3. The offer is good for 30 days.
    await ctx.execute_task(tell, to="customer", text="Please sign the offer")
    try:
        await ctx.wait_for_event_with_timeout("signed", timedelta(days=30))
    except TimeoutError:
        return "offer expired"

    # 4. Send the money.
    await ctx.execute_task(pay_out, loan_id=loan_id)
    return "paid out"
# [end:loan]
