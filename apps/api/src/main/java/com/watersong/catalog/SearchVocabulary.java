package com.watersong.catalog;

import com.watersong.library.SearchIndexVersion;
import java.util.ArrayList;
import java.util.List;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

/**
 * Corrige erros de digitação: palavra que não é início de nenhuma palavra indexada vira a palavra
 * mais próxima (distância de edição pequena). O vocabulário vem do índice FTS5 e fica em memória até a
 * biblioteca mudar.
 */
@Component
class SearchVocabulary {

    private record Term(String word, long docs) {
    }

    private final JdbcClient jdbc;
    private final SearchIndexVersion version;
    private volatile long loadedVersion = -1;
    private volatile List<Term> terms = List.of();

    SearchVocabulary(JdbcClient jdbc, SearchIndexVersion version) {
        this.jdbc = jdbc;
        this.version = version;
    }

    SearchQuery correct(SearchQuery query) {
        List<Term> vocabulary = vocabulary();
        List<String> fixed = new ArrayList<>();
        for (String token : query.tokens()) {
            fixed.add(correctToken(token, vocabulary));
        }
        return new SearchQuery(fixed);
    }

    private List<Term> vocabulary() {
        long current = version.current();
        if (current != loadedVersion) {
            synchronized (this) {
                if (current != loadedVersion) {
                    terms = jdbc.sql("SELECT term, doc FROM track_fts_vocab")
                            .query((rs, n) -> new Term(rs.getString(1), rs.getLong(2))).list();
                    loadedVersion = current;
                }
            }
        }
        return terms;
    }

    private static String correctToken(String token, List<Term> vocabulary) {
        if (token.length() < 3) {
            return token; // curto demais para adivinhar
        }
        int allowed = Math.max(1, token.length() / 4);
        String best = null;
        int bestDistance = Integer.MAX_VALUE;
        long bestDocs = -1;
        for (Term term : vocabulary) {
            String word = term.word();
            if (word.startsWith(token)) {
                return token; // já é começo de uma palavra existente
            }
            if (word.length() < token.length() - allowed) {
                continue;
            }
            // compara com a palavra inteira e com o começo dela (quem ainda está digitando)
            int distance = Math.min(distance(token, word, allowed),
                    word.length() > token.length() ? distance(token, word.substring(0, token.length()), allowed) : allowed + 1);
            if (distance <= allowed && (distance < bestDistance || distance == bestDistance && term.docs() > bestDocs)) {
                best = word;
                bestDistance = distance;
                bestDocs = term.docs();
            }
        }
        if (best == null) {
            return token;
        }
        // se casou só pelo começo, o prefixo basta; devolve a palavra inteira (a busca continua sendo por prefixo)
        return best;
    }

    /** Distância de edição (Damerau simplificada: inserir, apagar, trocar, transpor); para cedo se passar do limite. */
    static int distance(String a, String b, int limit) {
        int n = a.length();
        int m = b.length();
        if (Math.abs(n - m) > limit) {
            return limit + 1;
        }
        int[] beforePrevious = new int[m + 1];
        int[] previous = new int[m + 1];
        int[] row = new int[m + 1];
        for (int j = 0; j <= m; j++) {
            previous[j] = j;
        }
        for (int i = 1; i <= n; i++) {
            row[0] = i;
            int min = row[0];
            for (int j = 1; j <= m; j++) {
                int cost = a.charAt(i - 1) == b.charAt(j - 1) ? 0 : 1;
                int value = Math.min(Math.min(row[j - 1] + 1, previous[j] + 1), previous[j - 1] + cost);
                if (i > 1 && j > 1 && a.charAt(i - 1) == b.charAt(j - 2) && a.charAt(i - 2) == b.charAt(j - 1)) {
                    value = Math.min(value, beforePrevious[j - 2] + 1);
                }
                row[j] = value;
                min = Math.min(min, value);
            }
            if (min > limit) {
                return limit + 1;
            }
            int[] swap = beforePrevious;
            beforePrevious = previous;
            previous = row;
            row = swap;
        }
        return previous[m];
    }
}
