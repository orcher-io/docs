package shop;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import io.orcher.ApplicationException;
import io.orcher.testing.TestActor;
import io.orcher.testing.TestTaskContext;
import io.orcher.testing.TestWorkflowEnvironment;

import org.junit.jupiter.api.Test;

import shop.Refunds.Refund;

import java.time.Duration;
import java.util.List;

class RefundsTest {
    // [start:mocked]
    @Test
    void aSmallRefundIsSent() {
        var env = new TestWorkflowEnvironment();
        var send = env.mockTask(Refunds::sendRefund).returns("re_1");

        var refund = new Refund("1", 500);
        assertEquals("re_1", env.executeWorkflow(Refunds::refundOrder, refund));
        assertEquals(List.of(refund), send.calls());
    }

    // [end:mocked]

    // [start:failure]
    @Test
    void aRefundThatFailsIsLeftToAPerson() {
        var env = new TestWorkflowEnvironment();
        var send =
                env.mockTask(Refunds::sendRefund)
                        .failsWith(new IllegalStateException("the bank is closed"));

        assertEquals("by hand", env.executeWorkflow(Refunds::refundOrder, new Refund("1", 500)));
        assertEquals(3, send.callCount());
    }

    // [end:failure]

    // [start:events]
    @Test
    void aLargeRefundWaitsForApproval() {
        var env = new TestWorkflowEnvironment();
        env.mockTask(Refunds::sendRefund).withFn(refund -> "re_" + refund.orderId());

        var handle = env.startWorkflow(Refunds::refundOrder, new Refund("7", 50_000));
        assertEquals("waiting for approval", handle.query(Refunds::getStatus));
        handle.sendEvent("approved", true);
        assertEquals("re_7", handle.result());
    }

    // [end:events]

    // [start:time]
    @Test
    void aRefundNobodyApprovesIsRefused() {
        var env = new TestWorkflowEnvironment();
        var before = env.currentTime();

        // Three days pass on the environment's clock, and none on yours.
        assertEquals("refused", env.executeWorkflow(Refunds::refundOrder, new Refund("7", 50_000)));
        assertEquals(Duration.ofDays(3), Duration.between(before, env.currentTime()));
    }

    // [end:time]

    // [start:task]
    @Test
    void sendRefund() {
        var ctx = TestTaskContext.builder().attempt(2).build();
        assertEquals("re_1", Refunds.sendRefund(ctx, new Refund("1", 500)));
        assertEquals(1, ctx.heartbeatCount());

        var failed =
                assertThrows(
                        ApplicationException.class,
                        () -> Refunds.sendRefund(ctx, new Refund("1", 0)));
        assertEquals("InvalidAmount", failed.errorType());
    }

    // [end:task]

    // [start:actor]
    @Test
    void increment() {
        var counter = TestActor.of(new Refunds.Counter(), "page-1");
        counter.setState("n", 40);
        assertEquals(42, counter.invoke(Refunds.Counter::increment, 2));
    }
    // [end:actor]
}
