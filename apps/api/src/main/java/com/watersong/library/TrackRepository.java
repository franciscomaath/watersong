package com.watersong.library;

import org.springframework.data.jpa.repository.JpaRepository;

/** Repositório interno do módulo {@code library}: outros módulos usam {@link LibraryFiles}. */
interface TrackRepository extends JpaRepository<Track, Long> {
}
