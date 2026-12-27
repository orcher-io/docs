package shop;

import static org.junit.jupiter.api.Assertions.assertEquals;

import io.orcher.testing.TestWorkflowEnvironment;

import org.junit.jupiter.api.Test;

import shop.Receipts.Payment;

class ReceiptsTest {
    // [start:logic]
    @Test
    void showsTheAmountInDollars() {
        assertEquals("Thanks, Maria. You paid $12.05.", Receipts.receiptText("Maria", 1205));
    }

    // [end:logic]

    // [start:workflow]
    @Test
    void returnsTheMessageId() {
        var env = new TestWorkflowEnvironment();
        env.mockTask(Receipts::sendReceipt).returns("msg_test");

        var payment = new Payment("Maria", 1205);
        assertEquals("done, msg_test", env.executeWorkflow(Receipts::finishOrder, payment));
    }
    // [end:workflow]
}
