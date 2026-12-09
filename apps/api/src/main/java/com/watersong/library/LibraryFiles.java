package com.watersong.library;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Optional;
import org.springframework.stereotype.Service;

/**
 * Serviço público do módulo {@code library}: resolve o arquivo de uma faixa.
 * Outros módulos (ex.: {@code streaming}) usam este serviço, nunca o repositório.
 */
@Service
public class LibraryFiles {

    private final TrackRepository tracks;
    private final LibraryProperties properties;

    LibraryFiles(TrackRepository tracks, LibraryProperties properties) {
        this.tracks = tracks;
        this.properties = properties;
    }

    /** Caminho absoluto da faixa, ou vazio se não existe, escapa da raiz ou o arquivo sumiu. */
    public Optional<AudioFile> resolve(long trackId) {
        return tracks.findById(trackId).flatMap(this::toAudioFile);
    }

    private Optional<AudioFile> toAudioFile(Track track) {
        Path root = properties.absoluteRoot();
        Path file = root.resolve(track.getRelPath()).normalize();
        if (!file.startsWith(root) || !Files.isRegularFile(file)) {
            return Optional.empty();
        }
        return Optional.of(new AudioFile(file, track.getFormat()));
    }
}
