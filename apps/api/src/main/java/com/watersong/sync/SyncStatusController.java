package com.watersong.sync;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Estado da sincronização. Na etapa 1 não há hub: sempre {@code disabled}. */
@RestController
@RequestMapping("/api/sync")
class SyncStatusController {

    record SyncStatusDto(String state) {
    }

    @GetMapping("/status")
    SyncStatusDto status() {
        return new SyncStatusDto("disabled");
    }
}
