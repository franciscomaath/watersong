package com.watersong.streaming;

import com.watersong.library.AudioFile;
import com.watersong.library.LibraryFiles;
import java.io.IOException;
import java.nio.file.Files;
import java.time.Duration;
import java.util.Locale;
import org.springframework.core.io.FileSystemResource;
import org.springframework.core.io.Resource;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpRange;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

/**
 * Entrega o áudio de uma faixa. O HTTP Range (206 + Content-Range, 416 para faixa inválida)
 * é tratado pelo Spring MVC quando o corpo é um {@link Resource}.
 */
@RestController
@RequestMapping("/api/stream")
class StreamController {

    private final LibraryFiles libraryFiles;

    StreamController(LibraryFiles libraryFiles) {
        this.libraryFiles = libraryFiles;
    }

    @GetMapping("/{trackId}")
    ResponseEntity<Resource> stream(
            @PathVariable long trackId, @RequestHeader(value = HttpHeaders.RANGE, required = false) String range) {
        AudioFile audio = libraryFiles
                .resolve(trackId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Faixa " + trackId + " não existe"));
        long size = fileSize(audio, trackId);
        if (range != null && !satisfiable(range, size)) {
            return ResponseEntity.status(HttpStatus.REQUESTED_RANGE_NOT_SATISFIABLE)
                    .header(HttpHeaders.CONTENT_RANGE, "bytes */" + size)
                    .build();
        }
        return toResponse(audio);
    }

    private static long fileSize(AudioFile audio, long trackId) {
        try {
            return Files.size(audio.path());
        } catch (IOException e) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Arquivo da faixa " + trackId + " não encontrado");
        }
    }

    private static boolean satisfiable(String header, long size) {
        try {
            for (HttpRange r : HttpRange.parseRanges(header)) {
                if (r.getRangeStart(size) >= size) {
                    return false;
                }
            }
            return true;
        } catch (IllegalArgumentException e) {
            return false;
        }
    }

    private static ResponseEntity<Resource> toResponse(AudioFile audio) {
        return ResponseEntity.ok()
                .contentType(mediaType(audio.format()))
                .header(HttpHeaders.ACCEPT_RANGES, "bytes")
                .cacheControl(CacheControl.maxAge(Duration.ofHours(1)).cachePrivate())
                .body(new FileSystemResource(audio.path()));
    }

    static MediaType mediaType(String format) {
        return switch (format.toLowerCase(Locale.ROOT)) {
            case "mp3" -> MediaType.parseMediaType("audio/mpeg");
            case "flac" -> MediaType.parseMediaType("audio/flac");
            case "m4a", "aac", "mp4" -> MediaType.parseMediaType("audio/mp4");
            case "ogg", "oga", "opus" -> MediaType.parseMediaType("audio/ogg");
            case "wav" -> MediaType.parseMediaType("audio/wav");
            default -> MediaType.APPLICATION_OCTET_STREAM;
        };
    }
}
