package com.watersong.library;

import java.nio.file.Path;

/** Arquivo de áudio de uma faixa, já resolvido e validado dentro da pasta raiz. */
public record AudioFile(Path path, String format) {
}
