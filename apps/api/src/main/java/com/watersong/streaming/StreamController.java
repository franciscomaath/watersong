package com.watersong.streaming;

import com.watersong.library.AudioFile;
import com.watersong.library.LibraryFiles;
import java.time.Duration;
import java.util.Locale;
import org.springframework.core.io.FileSystemResource;
import org.springframework.core.io.Resource;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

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
    ResponseEntity<Resource> stream(@PathVariable long trackId) {
        return libraryFiles.resolve(trackId)
                .map(StreamController::toResponse)
                .orElseGet(() -> ResponseEntity.notFound().build());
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
