package com.watersong.catalog;

import com.watersong.common.Text;
import java.util.ArrayList;
import java.util.List;

/** Consulta de busca já normalizada: palavras (sem acento, minúsculas, só letras e números). */
record SearchQuery(List<String> tokens) {

    private static final int MAX_TOKENS = 8;

    static SearchQuery parse(String raw) {
        List<String> tokens = new ArrayList<>();
        StringBuilder current = new StringBuilder();
        for (char c : Text.fold(raw).toCharArray()) {
            if (Character.isLetterOrDigit(c)) {
                current.append(c);
            } else if (!current.isEmpty()) {
                tokens.add(current.toString());
                current.setLength(0);
            }
        }
        if (!current.isEmpty()) {
            tokens.add(current.toString());
        }
        return new SearchQuery(tokens.size() > MAX_TOKENS ? List.copyOf(tokens.subList(0, MAX_TOKENS)) : List.copyOf(tokens));
    }

    boolean isEmpty() {
        return tokens.isEmpty();
    }

    String text() {
        return String.join(" ", tokens);
    }

    /** Expressão FTS5: cada palavra é prefixo (digitando) e todas precisam aparecer. */
    String ftsExpression() {
        return tokens.stream().map(t -> "\"" + t + "\"*").reduce((a, b) -> a + " AND " + b).orElse("");
    }
}
