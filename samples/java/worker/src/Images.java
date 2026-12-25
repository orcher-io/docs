package shop;

import io.orcher.Task;
import io.orcher.TaskContext;

public class Images {
    @Task
    static String resize(TaskContext ctx, String url) {
        return url + "?w=640";
    }
}
