package com.watersong.library;

/** Pasta de música cadastrada. {@code path} é absoluto e só sai por rotas locais. */
public record LibraryRoot(long id, String path, String label, boolean enabled, String status, Long lastScanAt) {

    public static final String ONLINE = "online";
    public static final String OFFLINE = "offline";

    public boolean online() {
        return ONLINE.equals(status);
    }
}
