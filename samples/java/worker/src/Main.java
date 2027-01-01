// [start:main]
package shop;

import io.orcher.Worker;

public class Main {
    public static void main(String[] args) {
        Worker.builder()
                .taskQueue("greetings")
                .build()
                .run();
    }
}
// [end:main]
