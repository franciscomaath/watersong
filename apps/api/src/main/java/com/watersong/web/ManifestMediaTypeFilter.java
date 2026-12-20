package com.watersong.web;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.servlet.http.HttpServletResponseWrapper;
import java.io.IOException;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

/**
 * Entrega {@code *.webmanifest} como {@code application/manifest+json}. O servidor embutido não conhece essa
 * extensão e responderia {@code octet-stream}, que o iPhone não aceita para instalar o PWA (BUG-017).
 */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE + 10)
class ManifestMediaTypeFilter extends OncePerRequestFilter {

    static final String MANIFEST_TYPE = "application/manifest+json";

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        if (!request.getRequestURI().endsWith(".webmanifest")) {
            chain.doFilter(request, response);
            return;
        }
        chain.doFilter(request, new HttpServletResponseWrapper(response) {
            @Override
            public void setContentType(String type) {
                super.setContentType(MANIFEST_TYPE);
            }

            @Override
            public void setHeader(String name, String value) {
                super.setHeader(name, "Content-Type".equalsIgnoreCase(name) ? MANIFEST_TYPE : value);
            }
        });
        // se o recurso não definiu tipo nenhum, garante o certo antes de fechar
        if (!response.isCommitted() && response.getContentType() == null) {
            response.setContentType(MANIFEST_TYPE);
        }
    }
}
