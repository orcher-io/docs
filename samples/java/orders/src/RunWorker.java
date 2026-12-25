// [start:worker]
package shop;

import io.orcher.Worker;

public class RunWorker {
    public static void main(String[] args) {
        // Runs until the program is stopped, with Ctrl+C or SIGTERM.
        Worker.builder().serverUrl("http://localhost:50051").taskQueue("orders").build().run();
    }
}
// [end:worker]
