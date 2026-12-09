package com.watersong.library;

import java.nio.file.Path;
import org.springframework.boot.context.properties.ConfigurationProperties;

/** Configuração do módulo: pasta raiz da biblioteca (caminhos no banco são relativos a ela). */
@ConfigurationProperties("watersong.library")
public record LibraryProperties(Path root) {

    public Path absoluteRoot() {
        return root.toAbsolutePath().normalize();
    }
}
