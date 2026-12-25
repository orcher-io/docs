package shop;

import io.orcher.Workflow;
import io.orcher.WorkflowContext;

public class Greetings {
    @Workflow
    static String greet(WorkflowContext ctx, String name) {
        return "Hello, " + name;
    }
}
