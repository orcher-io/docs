// A process that takes weeks: content/guides/patterns/long-running/index.mdx.
package shop;

import io.orcher.Task;
import io.orcher.TaskContext;
import io.orcher.Workflow;
import io.orcher.WorkflowContext;
import java.time.Duration;
import java.util.List;
import java.util.Optional;

public class Loans {
    record Message(String to, String text) {}

    @Task(retry = 20)
    static void tell(TaskContext ctx, Message message) {
        // Send an email, or a message in your office chat.
        System.out.println("to the " + message.to() + ": " + message.text());
    }

    @Task(retry = 20)
    static int checkCredit(TaskContext ctx, String documents) {
        // Ask the credit agency. Return the score.
        System.out.println("credit checked with " + documents);
        return 712;
    }

    @Task(retry = 20)
    static void payOut(TaskContext ctx, String loanId) {
        // Tell the bank to send the money. Use the loan ID as the payment reference,
        // so that a second try doesn't pay twice.
        System.out.println("loan " + loanId + " paid out");
    }

    // [start:loan]
    @Workflow
    static String businessLoan(WorkflowContext ctx, String loanId) {
        // 1. Ask for the documents, and remind the customer every 5 days.
        Optional<String> documents = Optional.empty();
        for (String text :
                List.of("Send us your documents", "We still need them", "Last reminder")) {
            ctx.executeTask(Loans::tell, new Message("customer", text)).await();
            documents = ctx.waitForEventWithTimeout("documents", String.class, Duration.ofDays(5));
            if (documents.isPresent()) break;
        }
        if (documents.isEmpty()) return "no documents";

        // 2. Check the credit, and let a person decide. After 2 days, ask the manager.
        int score = ctx.executeTask(Loans::checkCredit, documents.get()).await();
        Optional<Boolean> approved = Optional.empty();
        for (String person : List.of("loan officer", "manager")) {
            String question = "Loan " + loanId + ", score " + score + ". Do we approve it?";
            ctx.executeTask(Loans::tell, new Message(person, question)).await();
            approved = ctx.waitForEventWithTimeout("decision", Boolean.class, Duration.ofDays(2));
            if (approved.isPresent()) break;
        }
        if (!approved.orElse(false)) {
            ctx.executeTask(Loans::tell, new Message("customer", "We can't offer a loan"))
                    .await();
            return "declined";
        }

        // 3. The offer is good for 30 days.
        ctx.executeTask(Loans::tell, new Message("customer", "Please sign the offer")).await();
        var signed = ctx.waitForEventWithTimeout("signed", String.class, Duration.ofDays(30));
        if (signed.isEmpty()) return "offer expired";

        // 4. Send the money.
        ctx.executeTask(Loans::payOut, loanId).await();
        return "paid out";
    }
    // [end:loan]
}
