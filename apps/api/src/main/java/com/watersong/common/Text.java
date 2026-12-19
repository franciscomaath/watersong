package com.watersong.common;

import java.text.Normalizer;
import java.util.Locale;
import java.util.regex.Pattern;

/** Normalização simples de texto para ordenar e buscar (sem acento, minúsculas). */
public final class Text {

    private static final Pattern MARKS = Pattern.compile("\\p{M}+");
    private static final Pattern SPACES = Pattern.compile("\\s+");

    private Text() {
    }

    /** NFKD, sem acentos, minúsculas, espaços únicos e sem espaço nas pontas. */
    public static String fold(String text) {
        if (text == null) {
            return "";
        }
        String decomposed = Normalizer.normalize(text, Normalizer.Form.NFKD);
        String plain = MARKS.matcher(decomposed).replaceAll("");
        return SPACES.matcher(plain.toLowerCase(Locale.ROOT)).replaceAll(" ").trim();
    }

    /** Como {@link #fold} sem o artigo "the " do começo (para ordenar artistas). */
    public static String sortKey(String text) {
        String folded = fold(text);
        return folded.startsWith("the ") ? folded.substring(4) : folded;
    }
}
