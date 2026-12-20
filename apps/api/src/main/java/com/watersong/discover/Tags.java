package com.watersong.discover;

import com.watersong.common.Text;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.regex.Pattern;

/** Normalização de gênero e década do contrato §3.10. */
final class Tags {

    private static final Pattern SPLIT = Pattern.compile("[;/,]");
    /** Parte só com números, parênteses ou espaços (código ID3 como "(17)"). */
    private static final Pattern CODE = Pattern.compile("[\\d\\s()\\[\\]]*");

    private Tags() {
    }

    /** Gêneros da faixa: chave normalizada (sem acento/caixa) -> grafia original, sem repetir a chave. */
    static Map<String, String> genres(String genre) {
        Map<String, String> result = new LinkedHashMap<>();
        if (genre == null) {
            return result;
        }
        for (String raw : SPLIT.split(genre)) {
            String part = raw.trim();
            if (part.isEmpty() || CODE.matcher(part).matches()) {
                continue;
            }
            result.putIfAbsent(Text.fold(part), part);
        }
        return result;
    }

    static String genreKey(String genre) {
        return genre == null ? "" : Text.fold(genre);
    }

    /** Década da faixa (ano da faixa ou, sem ele, do álbum), de 1900 até o ano atual + 1; senão {@code null}. */
    static Integer decade(Integer trackYear, Integer albumYear, int currentYear) {
        Integer year = trackYear != null ? trackYear : albumYear;
        if (year == null || year < 1900 || year > currentYear + 1) {
            return null;
        }
        return year / 10 * 10;
    }

}
