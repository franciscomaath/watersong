package com.watersong.library;

import java.nio.file.Path;
import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * Configuração do módulo: pasta raiz da biblioteca (caminhos no banco são relativos a ela)
 * e pasta das miniaturas de capa. Os valores são String de propósito: o conversor de Path
 * do Spring trata valores como {@code ../..} como recurso de classpath e os rejeita.
 */
@ConfigurationProperties("watersong.library")
public record LibraryProperties(String root, String coverCache) {

    public LibraryProperties {
        if (coverCache == null || coverCache.isBlank()) {
            coverCache = "./cache/covers";
        }
    }

    public Path absoluteRoot() {
        return Path.of(root).toAbsolutePath().normalize();
    }

    public Path absoluteCoverCache() {
        return Path.of(coverCache).toAbsolutePath().normalize();
    }
}
