package com.watersong.library;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.text.Normalizer;
import java.util.HexFormat;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Chave lógica da música: SHA-1 (hex) de {@code norm(artista principal) + "|" + norm(título)}.
 * A mesma música em FLAC no PC e em MP3 no celular tem a mesma chave. Regras no SPEC.md.
 */
public final class TrackKey {

    private static final Pattern MARKS = Pattern.compile("\\p{M}+");
    private static final Pattern BRACKETS = Pattern.compile("\\([^()]*\\)|\\[[^\\[\\]]*\\]");
    private static final Pattern DASH_SUFFIX = Pattern.compile("\\s+-\\s+([^-]*)$");
    private static final Pattern FEATURING = Pattern.compile("(?:^|\\s*[(\\[]?\\s*)\\b(?:feat|ft|featuring)\\b.*$");
    private static final Pattern PRINCIPAL_END = Pattern.compile(";|/|\\s+(?:feat\\b|ft\\.|featuring\\b)");
    private static final Pattern DASHES = Pattern.compile("\\s+[\u2013\u2014]\\s+");
    private static final Pattern FEAT_NOTE = Pattern.compile("^\\s*(?:feat|ft|featuring)\\b.*");
    private static final Pattern FEAT_GROUP = Pattern.compile("[(\\[]\\s*(?:feat|ft|featuring)\\b[^()\\[\\]]*[)\\]]");
    private static final Pattern APOSTROPHES = Pattern.compile("['’‘`´]");
    private static final Pattern PUNCTUATION = Pattern.compile("[^\\p{L}\\p{N}&]+");
    private static final Pattern YEAR = Pattern.compile("\\b(?:19|20)\\d{2}\\b");
    private static final Pattern ONLY_YEAR = Pattern.compile("\\s*(?:19|20)\\d{2}\\s*");
    private static final Pattern REMASTER = Pattern.compile("remaster|deluxe|\\bmono\\b|\\bstereo\\b");
    private static final Pattern VERSION = Pattern.compile("\\bversion\\b|\\bversao\\b");

    private TrackKey() {
    }

    public static String of(String artist, String title) {
        return sha1(principalArtist(artist) + "|" + normalizeTitle(title));
    }

    /** Artista principal já normalizado: até o primeiro {@code ;}, {@code /}, " feat" ou " ft.". */
    static String principalArtist(String artist) {
        String text = FEAT_GROUP.matcher(lowerWithoutAccents(artist == null ? "" : artist)).replaceAll(" ");
        Matcher end = PRINCIPAL_END.matcher(text);
        if (end.find()) {
            text = text.substring(0, end.start());
        }
        return clean(text);
    }

    /** Título normalizado: sem versão/remaster/feat, sem pontuação; mantém live e acústico. */
    static String normalizeTitle(String title) {
        String text = DASHES.matcher(lowerWithoutAccents(title == null ? "" : title)).replaceAll(" - ");
        text = removeVersionGroups(text);
        text = removeVersionSuffixes(text);
        text = FEATURING.matcher(text).replaceFirst("");
        String cleaned = clean(text);
        // título formado só por "versão": não deixa vazio, usa o texto original limpo
        return cleaned.isEmpty() ? clean(lowerWithoutAccents(title == null ? "" : title)) : cleaned;
    }

    private static String removeVersionGroups(String text) {
        String previous;
        do {
            previous = text;
            Matcher m = BRACKETS.matcher(text);
            StringBuilder out = new StringBuilder();
            while (m.find()) {
                String inside = m.group().substring(1, m.group().length() - 1);
                m.appendReplacement(out, Matcher.quoteReplacement(isVersionNote(inside) ? " " : m.group()));
            }
            m.appendTail(out);
            text = out.toString();
        } while (!text.equals(previous));
        return text;
    }

    private static String removeVersionSuffixes(String text) {
        Matcher m = DASH_SUFFIX.matcher(text);
        while (m.find() && isVersionNote(m.group(1))) {
            text = text.substring(0, m.start());
            m = DASH_SUFFIX.matcher(text);
        }
        return text;
    }

    /** "2015 Remaster", "Remastered 2011", "Deluxe", "Mono", "Versão 2009", "1999"… */
    private static boolean isVersionNote(String note) {
        if (FEAT_NOTE.matcher(note).matches() || ONLY_YEAR.matcher(note).matches() || REMASTER.matcher(note).find()) {
            return true;
        }
        return VERSION.matcher(note).find() && YEAR.matcher(note).find();
    }

    private static String lowerWithoutAccents(String text) {
        String decomposed = Normalizer.normalize(text, Normalizer.Form.NFKD);
        return MARKS.matcher(decomposed).replaceAll("").toLowerCase(Locale.ROOT);
    }

    /** Tira apóstrofos, troca outra pontuação por espaço (mantém {@code &}) e junta os espaços. */
    private static String clean(String text) {
        String noApostrophes = APOSTROPHES.matcher(text).replaceAll("");
        return PUNCTUATION.matcher(noApostrophes).replaceAll(" ").trim();
    }

    private static String sha1(String text) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-1").digest(text.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }
}
