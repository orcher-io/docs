// [start:main]
package shop;

import io.orcher.Worker;

public class Main {
    public static void main(String[] args) {
        Worker.builder()
                .serverUrl("http://localhost:50051")
                .namespace("default")
                .taskQueue("greetings")
                .build()
                .run();
    }
}
// [end:main]
