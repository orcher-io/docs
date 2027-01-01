// The samples for content/guides/sdk/java/client.mdx.
package shop;

import io.orcher.Client;
import io.orcher.ClientException;
import io.orcher.Compression;
import io.orcher.CreateNamespaceOptions;
import io.orcher.Encryption;
import io.orcher.ErrorCode;
import io.orcher.ListWorkflowsOptions;
import io.orcher.Query;
import io.orcher.RetryPolicy;
import io.orcher.StartWorkflowOptions;
import io.orcher.StreamChunk;
import io.orcher.Task;
import io.orcher.TaskContext;
import io.orcher.TlsConfig;
import io.orcher.Update;
import io.orcher.UpdateOptions;
import io.orcher.Worker;
import io.orcher.Workflow;
import io.orcher.WorkflowContext;
import io.orcher.WorkflowException;
import io.orcher.WorkflowHandle;
import io.orcher.WorkflowIdReusePolicy;
import io.orcher.WorkflowStatus;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;

public class Clients {
    public record Order(String id) {}

    @Task
    static String writeNote(TaskContext ctx, String orderId) {
        for (String token : new String[] {"Thank ", "you"}) {
            ctx.stream("tokens").write(token);
        }
        return "ch_" + orderId;
    }

    @Workflow
    static String processOrder(WorkflowContext ctx, Order order) {
        ctx.setState("status", "packing");
        ctx.waitForEvent("packed", Boolean.class);
        return ctx.executeTask(Clients::writeNote, order.id()).await();
    }

    @Query
    static String getStatus(WorkflowContext ctx) {
        return ctx.getState("status", String.class).orElse("new");
    }

    @Update
    static boolean changeAddress(WorkflowContext ctx, String address) {
        ctx.setState("address", address);
        return true;
    }

    // [start:environment]
    static Client connectFromEnvironment() {
        // ORCHER_SERVER_URL, ORCHER_NAMESPACE and ORCHER_API_KEY say where to connect.
        return Client.builder().build();
    }

    // [end:environment]

    // [start:connect]
    static Client connect() {
        return Client.builder()
                .serverUrl("https://orcher.example.com")
                .namespace("production")
                .apiKey(System.getenv("PRODUCTION_ORCHER_KEY"))
                .build();
    }

    // [end:connect]

    // [start:tls]
    static Client connectWithCertificates() throws IOException {
        var folder = Path.of("/etc/orcher");
        var tls =
                TlsConfig.create()
                        .caCert(Files.readAllBytes(folder.resolve("ca.pem")))
                        .clientCert(
                                Files.readAllBytes(folder.resolve("client.pem")),
                                Files.readAllBytes(folder.resolve("client-key.pem")));
        return Client.builder().serverUrl("https://orcher.internal:50051").tls(tls).build();
    }

    // [end:tls]

    // [start:start]
    static String start(Client client) {
        var handle =
                client.startWorkflow(
                        Clients::processOrder,
                        new Order("42"),
                        StartWorkflowOptions.taskQueue("orders")
                                .workflowId("order-42")
                                .workflowExecutionTimeout(Duration.ofHours(24)));
        return handle.result();
    }

    // [end:start]

    // [start:elsewhere]
    /** Runs in another program. */
    interface Billing {
        @Workflow(name = "send_invoice")
        String sendInvoice(WorkflowContext ctx, Order order);
    }

    static WorkflowHandle<String> bill(Client client, Order order) {
        var options = StartWorkflowOptions.taskQueue("billing");
        return client.startWorkflow(Billing::sendInvoice, order, options);
    }

    // [end:elsewhere]

    // [start:start-once]
    static WorkflowHandle<String> startOnce(Client client, Order order) {
        String id = "order-" + order.id();
        var options =
                StartWorkflowOptions.taskQueue("orders")
                        .workflowId(id)
                        .workflowIdReusePolicy(WorkflowIdReusePolicy.REJECT_DUPLICATE);
        try {
            return client.startWorkflow(Clients::processOrder, order, options);
        } catch (WorkflowException e) {
            if (e.code() == ErrorCode.WORKFLOW_ALREADY_EXISTS) {
                return client.getWorkflowHandle(String.class, id);
            }
            throw e;
        }
    }

    // [end:start-once]

    // [start:retry]
    static WorkflowHandle<String> startWithRetries(Client client) {
        var retries = RetryPolicy.maxAttempts(3).initialInterval(Duration.ofMinutes(1));
        return client.startWorkflow(
                Clients::processOrder,
                new Order("42"),
                StartWorkflowOptions.taskQueue("orders").retryPolicy(retries));
    }

    // [end:retry]

    // [start:cron]
    static WorkflowHandle<String> everyMorning(Client client) {
        return client.startWorkflow(
                Clients::processOrder,
                new Order("daily"),
                StartWorkflowOptions.taskQueue("orders")
                        .workflowId("daily-order")
                        .cronSchedule("0 9 * * *"));
    }

    // [end:cron]

    // [start:handle]
    static void work(Client client) {
        var handle = client.getWorkflowHandle(String.class, "order-42");

        String status = handle.query(Clients::getStatus);
        boolean changed = handle.update(Clients::changeAddress, "1 New Street");
        handle.sendEvent("packed", true);
        System.out.println(status + ", address changed: " + changed);
    }

    // [end:handle]

    // [start:update-id]
    /** Called once for each request that reaches one of your servers. */
    static boolean changeAddressOnce(Client client, String requestId, String address) {
        var handle = client.getWorkflowHandle(String.class, "order-42");
        return handle.update(
                Clients::changeAddress, address, UpdateOptions.defaults().updateId(requestId));
    }

    // [end:update-id]

    // [start:deadline]
    static String waitBriefly(WorkflowHandle<String> handle) {
        try {
            return handle.result(Duration.ofSeconds(10));
        } catch (ClientException e) {
            if (e.code() == ErrorCode.TIMEOUT) {
                return "still running"; // the workflow goes on
            }
            throw e;
        }
    }

    // [end:deadline]

    // [start:stop]
    static void stop(Client client) {
        // Ask the workflow to cancel, and give it a minute to clean up.
        client.getWorkflowHandle(String.class, "order-42").cancel(Duration.ofMinutes(1));

        // Or end another at once.
        client.getWorkflowHandle(String.class, "order-43").terminate("created by mistake");
    }

    // [end:stop]

    // [start:reset]
    static String reset(Client client) {
        var handle = client.getWorkflowHandle(String.class, "order-42");
        String runId = handle.reset(12, "fixed the tax rate");
        return handle.forRun(runId).result();
    }

    // [end:reset]

    // [start:stream]
    static void printTokens(WorkflowHandle<String> handle) {
        for (StreamChunk chunk : handle.stream("tokens")) {
            System.out.print(chunk.value(String.class));
        }
        // The run has ended.
    }

    // [end:stream]

    // [start:list]
    static void listFailed(Client client) {
        var options =
                ListWorkflowsOptions.defaults()
                        .workflowType("processOrder")
                        .status(WorkflowStatus.FAILED);
        while (true) {
            var page = client.listWorkflows(options);
            for (var workflow : page.workflows()) {
                System.out.println(workflow.workflowId() + " " + workflow.startTime());
            }
            if (!page.hasNextPage()) {
                return;
            }
            options = options.pageToken(page.nextPageToken());
        }
    }

    // [end:list]

    // [start:namespaces]
    static void addCustomer(Client client, String customer, String email) {
        // Orders of this customer stay readable for 90 days after they end.
        client.createNamespace(
                customer,
                90,
                CreateNamespaceOptions.defaults()
                        .description("Orders of " + customer)
                        .ownerEmail(email));
    }

    static void closeAccount(Client client, String customer) {
        // No new orders. Those that are open go on to their end.
        client.deprecateNamespace(customer);
    }

    // [end:namespaces]

    // [start:errors]
    static String explain(WorkflowHandle<String> handle) {
        try {
            return "it completed with " + handle.result();
        } catch (WorkflowException e) {
            return switch (e.code()) {
                case WORKFLOW_NOT_FOUND -> "no such workflow";
                case WORKFLOW_CANCELED -> "it was cancelled";
                default -> e.reason();
            };
        } catch (ClientException e) {
            return e.code() + ", try again: " + e.isRetryable();
        }
    }

    // [end:errors]

    // [start:encryption]
    static Client encryptedClient(byte[] key) {
        var encryption = Encryption.withKey(key).keyId("2026-12");
        return Client.builder().encryption(encryption).build();
    }

    static Worker encryptedWorker(byte[] key) {
        var encryption = Encryption.withKey(key).keyId("2026-12");
        return Worker.builder().taskQueue("orders").encryption(encryption).build();
    }
    // [end:encryption]

    // [start:rotation]
    static Encryption rotated(byte[] oldKey, byte[] newKey) {
        return Encryption.withKey(newKey).keyId("2027").decryptionKey("2026", oldKey);
    }

    // [end:rotation]

    // [start:reject]
    static Client strictClient(byte[] key) {
        var encryption = Encryption.withKey(key).rejectUnencrypted();
        return Client.builder().encryption(encryption).build();
    }

    static Worker strictWorker(byte[] key) {
        var encryption = Encryption.withKey(key).rejectUnencrypted();
        return Worker.builder().taskQueue("orders").encryption(encryption).build();
    }

    // [end:reject]

    // [start:compression]
    static Client compressedClient(Encryption encryption) {
        return Client.builder().encryption(encryption).compression(Compression.GZIP).build();
    }

    static Worker compressedWorker(Encryption encryption) {
        return Worker.builder()
                .taskQueue("orders")
                .encryption(encryption)
                .compression(Compression.GZIP)
                .build();
    }
    // [end:compression]
}
