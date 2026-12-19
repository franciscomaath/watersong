package com.watersong.common;

import java.security.SecureRandom;
import java.util.UUID;

/** Gera UUID v7 (ordenável pelo tempo) como texto: é o formato dos ids sincronizados. */
public final class Ids {

    private static final SecureRandom RANDOM = new SecureRandom();

    private Ids() {
    }

    public static String uuidV7() {
        return uuidV7(System.currentTimeMillis());
    }

    public static String uuidV7(long epochMillis) {
        long msb = (epochMillis << 16) | 0x7000L | (RANDOM.nextInt() & 0x0FFF);
        long lsb = (RANDOM.nextLong() & 0x3FFFFFFFFFFFFFFFL) | 0x8000000000000000L;
        return new UUID(msb, lsb).toString();
    }
}
