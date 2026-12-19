package com.watersong.library;

import java.util.concurrent.atomic.AtomicLong;
import org.springframework.stereotype.Component;

/**
 * Contador que muda quando o catálogo ou a visibilidade das pastas muda (leitura, remoção, online/offline).
 * A busca guarda candidatos em memória e os descarta quando o número muda.
 */
@Component
public class SearchIndexVersion {

    private final AtomicLong version = new AtomicLong();

    public long current() {
        return version.get();
    }

    public void bump() {
        version.incrementAndGet();
    }
}
