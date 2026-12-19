package com.watersong.library;

import java.time.Instant;

public record ScanStatusDto(
        String state,
        Long rootId,
        Instant startedAt,
        Instant finishedAt,
        int filesSeen,
        int filesProcessed,
        int filesSkipped,
        int filesRemoved,
        int errors,
        String lastError) {

    static final String IDLE = "idle";
    static final String RUNNING = "running";
    static final String FAILED = "failed";
}
