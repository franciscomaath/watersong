package com.watersong.system;

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;

@Component
@ConditionalOnProperty(name = "watersong.fake-system", havingValue = "true", matchIfMissing = true)
public class FakeTray implements TraySupport {

    private volatile boolean installed;
    private volatile Runnable open;
    private volatile Runnable scanNow;
    private volatile Runnable quit;

    @Override
    public void install(Runnable open, Runnable scanNow, Runnable quit) {
        this.open = open;
        this.scanNow = scanNow;
        this.quit = quit;
        this.installed = true;
    }

    @Override
    public void remove() {
        this.installed = false;
    }

    public boolean installed() {
        return installed;
    }

    public void clickOpen() {
        open.run();
    }

    public void clickScanNow() {
        scanNow.run();
    }

    public void clickQuit() {
        quit.run();
    }
}
