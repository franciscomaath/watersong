package com.watersong.system;

import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;

@Component
@ConditionalOnProperty(name = "watersong.fake-system", havingValue = "true", matchIfMissing = true)
public class FakeAppWindow implements AppWindow {

    private final List<String> opened = new CopyOnWriteArrayList<>();

    @Override
    public void open(String url) {
        opened.add(url);
    }

    public List<String> opened() {
        return List.copyOf(opened);
    }
}
