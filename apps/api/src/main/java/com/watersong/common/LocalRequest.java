package com.watersong.common;

import jakarta.servlet.http.HttpServletRequest;
import java.util.Collections;
import java.util.Locale;
import java.util.Set;

/**
 * Regra de "só no próprio computador" (contrato §1.1). O IP de origem não basta: o
 * {@code tailscale serve} também chega por 127.0.0.1. Vale: {@code Host} é localhost ou 127.0.0.1
 * (com ou sem porta) e não há cabeçalho de proxy.
 */
public final class LocalRequest {

    private static final Set<String> HOSTS = Set.of("localhost", "127.0.0.1");
    private static final Set<String> PROXY_HEADERS = Set.of("x-forwarded-for", "x-forwarded-host",
            "x-forwarded-proto", "x-forwarded-port", "x-real-ip", "forwarded", "via");

    private LocalRequest() {
    }

    public static boolean isLocal(HttpServletRequest request) {
        return hostIsLocal(request.getHeader("Host")) && !hasProxyHeaders(request);
    }

    static boolean hostIsLocal(String hostHeader) {
        if (hostHeader == null) {
            return false;
        }
        String host = hostHeader.trim().toLowerCase(Locale.ROOT);
        int colon = host.lastIndexOf(':');
        if (colon >= 0) {
            String port = host.substring(colon + 1);
            if (port.isEmpty() || !port.chars().allMatch(Character::isDigit)) {
                return false;
            }
            host = host.substring(0, colon);
        }
        return HOSTS.contains(host);
    }

    static boolean hasProxyHeaders(HttpServletRequest request) {
        for (String name : Collections.list(request.getHeaderNames())) {
            String lower = name.toLowerCase(Locale.ROOT);
            if (PROXY_HEADERS.contains(lower) || lower.startsWith("tailscale-")) {
                return true;
            }
        }
        return false;
    }
}
