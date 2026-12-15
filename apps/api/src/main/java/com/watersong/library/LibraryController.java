package com.watersong.library;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import org.springframework.core.io.FileSystemResource;
import org.springframework.core.io.Resource;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.context.request.WebRequest;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api")
class LibraryController {

    private final LibraryScanService scanService;
    private final CoverService covers;

    LibraryController(LibraryScanService scanService, CoverService covers) {
        this.scanService = scanService;
        this.covers = covers;
    }

    @PostMapping("/library/scan")
    @ResponseStatus(HttpStatus.ACCEPTED)
    ScanStatusDto scan() {
        return scanService.start();
    }

    @GetMapping("/library/scan/status")
    ScanStatusDto status() {
        return scanService.status();
    }

    @GetMapping("/covers/{albumId}")
    ResponseEntity<Resource> cover(@PathVariable long albumId,
            @RequestParam(defaultValue = "300") int size, WebRequest request) throws IOException {
        if (!CoverThumbnails.SIZES.contains(size)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "size deve ser 96, 300 ou 600");
        }
        Path file = covers.find(albumId, size)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Álbum " + albumId + " não tem capa"));
        String etag = "\"" + Files.size(file) + "-" + Files.getLastModifiedTime(file).toMillis() + "\"";
        if (request.checkNotModified(etag)) {
            return null;
        }
        return ResponseEntity.ok()
                .eTag(etag)
                .cacheControl(CacheControl.maxAge(Duration.ofDays(7)).cachePrivate())
                .contentType(MediaType.IMAGE_JPEG)
                .body(new FileSystemResource(file));
    }
}
