package com.watersong.library;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

/**
 * Faixa da biblioteca. Por ora mapeia só o que o stream precisa; o scanner (Tarefa 4)
 * estende esta entidade com as demais colunas de {@code tracks}.
 */
@Entity
@Table(name = "tracks")
class Track {

    @Id
    private Long id;

    @Column(name = "rel_path", nullable = false)
    private String relPath;

    @Column(nullable = false)
    private String format;

    protected Track() {
    }

    Long getId() {
        return id;
    }

    String getRelPath() {
        return relPath;
    }

    String getFormat() {
        return format;
    }
}
