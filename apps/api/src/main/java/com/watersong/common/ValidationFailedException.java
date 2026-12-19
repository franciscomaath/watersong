package com.watersong.common;

import java.util.Map;

/** Erro 400 com um motivo por campo (ex.: {@code "profiles[1].username"}), no mesmo formato da validação do corpo. */
public class ValidationFailedException extends RuntimeException {

    private final transient Map<String, String> errors;

    public ValidationFailedException(Map<String, String> errors) {
        super("Dados inválidos");
        this.errors = Map.copyOf(errors);
    }

    public Map<String, String> errors() {
        return errors;
    }
}
