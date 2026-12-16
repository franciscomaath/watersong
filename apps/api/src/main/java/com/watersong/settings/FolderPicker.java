package com.watersong.settings;

import java.nio.file.Path;
import java.util.Optional;

/** Seletor nativo de pasta. Atrás de uma interface para os testes nunca abrirem um diálogo de verdade. */
public interface FolderPicker {

    /** Abre o seletor e espera. Vazio = o usuário cancelou. */
    Optional<Path> pick();

    /** Já existe um seletor aberto. */
    class BusyException extends RuntimeException {
        public BusyException() {
            super("O seletor de pastas já está aberto");
        }
    }

    /** Não foi possível abrir o seletor neste computador. */
    class UnavailableException extends RuntimeException {
        public UnavailableException(String message, Throwable cause) {
            super(message, cause);
        }
    }
}
