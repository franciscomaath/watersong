package com.watersong.common;

/**
 * Índice fracionário em texto, usado em {@code playlist_items.position}. A ordem é a ordem
 * binária (ASCII) das chaves. Dígitos: {@code 0-9A-Za-z} (base 62). Uma chave nunca termina em "0",
 * então sempre existe uma chave entre duas vizinhas.
 */
public final class FractionalIndex {

    private static final String DIGITS = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
    private static final int BASE = DIGITS.length();

    private FractionalIndex() {
    }

    /** Chave entre {@code before} e {@code after}; {@code null} = começo/fim da lista. */
    public static String between(String before, String after) {
        String a = before == null ? "" : before;
        if (after != null) {
            if (after.isEmpty() || a.compareTo(after) >= 0) {
                throw new IllegalArgumentException("before deve ser menor que after: " + before + " / " + after);
            }
            return midpoint(a, after);
        }
        return append(a);
    }

    /** Depois da última chave: sobe o primeiro dígito, o que mantém as chaves curtas. */
    private static String append(String a) {
        if (a.isEmpty()) {
            return String.valueOf(DIGITS.charAt(BASE / 2));
        }
        int first = DIGITS.indexOf(a.charAt(0));
        if (first < BASE - 1) {
            return String.valueOf(DIGITS.charAt(first + 1));
        }
        return DIGITS.charAt(BASE - 1) + append(a.substring(1));
    }

    private static String midpoint(String a, String b) {
        int common = 0;
        while (common < b.length() && digit(a, common) == b.charAt(common)) {
            common++;
        }
        if (common > 0) {
            return b.substring(0, common) + midpoint(a.substring(Math.min(common, a.length())), b.substring(common));
        }
        int da = a.isEmpty() ? 0 : DIGITS.indexOf(a.charAt(0));
        int db = DIGITS.indexOf(b.charAt(0));
        if (db - da > 1) {
            return String.valueOf(DIGITS.charAt((da + db) / 2));
        }
        if (b.length() > 1) {
            return b.substring(0, 1);
        }
        // dígitos vizinhos e b sem mais dígitos: fica no dígito de a e sobe o resto
        return DIGITS.charAt(da) + append(a.length() > 1 ? a.substring(1) : "");
    }

    private static char digit(String s, int index) {
        return index < s.length() ? s.charAt(index) : '0';
    }
}
