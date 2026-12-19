package com.watersong.settings;

import com.watersong.common.LocalRequest;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Deque;
import java.util.List;
import java.util.Locale;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

/**
 * Guarda das rotas só locais (contrato §1.1): {@code /api/settings/**}, {@code /api/setup/**}, {@code /api/auth/profiles} e {@code /api/auth/select} só respondem
 * quando o Host é localhost/127.0.0.1 e não há cabeçalho de proxy. Roda antes do Spring Security, então a
 * resposta é 403 mesmo sem sessão (nunca 401 primeiro).
 */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE)
class LocalOnlyFilter extends OncePerRequestFilter {

    private static final String BODY = """
            {"type":"about:blank","title":"Forbidden","status":403,"detail":"Disponível só no próprio computador","instance":"%s"}""";

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        return !isLocalOnlyPath(request.getRequestURI());
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        if (LocalRequest.isLocal(request)) {
            chain.doFilter(request, response);
            return;
        }
        response.setStatus(HttpServletResponse.SC_FORBIDDEN);
        response.setContentType(MediaType.APPLICATION_PROBLEM_JSON_VALUE);
        response.setCharacterEncoding(StandardCharsets.UTF_8.name());
        String instance = request.getRequestURI().replace("\\", "").replace("\"", "");
        response.getWriter().write(BODY.formatted(instance));
    }

    /** Normaliza como o servidor: decodifica %XX, tira ;params, resolve . e .., ignora maiúsculas e barras repetidas. */
    static boolean isLocalOnlyPath(String uri) {
        if (uri == null) {
            return false;
        }
        String path = uri;
        for (int i = 0; i < 2; i++) { // dupla codificação também conta
            try {
                path = URLDecoder.decode(path.replace("+", "%2B"), StandardCharsets.UTF_8);
            } catch (IllegalArgumentException e) {
                return true; // codificação inválida em rota desconhecida: trata como protegida
            }
        }
        Deque<String> parts = new ArrayDeque<>();
        for (String part : path.replace('\\', '/').split("/")) {
            int semicolon = part.indexOf(';');
            String segment = (semicolon >= 0 ? part.substring(0, semicolon) : part).trim().toLowerCase(Locale.ROOT);
            if (segment.isEmpty() || segment.equals(".")) {
                continue;
            }
            if (segment.equals("..")) {
                parts.pollLast();
            } else {
                parts.addLast(segment);
            }
        }
        if (parts.size() < 2 || !parts.peekFirst().equals("api")) {
            return false;
        }
        List<String> segments = new ArrayList<>(parts);
        String second = segments.get(1);
        if (second.equals("auth") && segments.size() >= 3) {
            return segments.get(2).equals("profiles") || segments.get(2).equals("select");
        }
        return second.equals("settings") || second.equals("setup");
    }
}
