package com.watersong.settings;

import java.nio.file.Path;
import java.util.Optional;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;

/** Seletor falso (WATERSONG_FAKE_SYSTEM=true): devolve a pasta combinada, sem abrir diálogo nenhum. */
@Component
@ConditionalOnProperty(name = "watersong.fake-system", havingValue = "true", matchIfMissing = true)
public class FakeFolderPicker implements FolderPicker {

    private volatile Path next;
    private volatile boolean busy;

    public void willPick(Path path) {
        this.next = path;
    }

    public void willBeBusy(boolean busy) {
        this.busy = busy;
    }

    @Override
    public Optional<Path> pick() {
        if (busy) {
            throw new BusyException();
        }
        return Optional.ofNullable(next);
    }
}
