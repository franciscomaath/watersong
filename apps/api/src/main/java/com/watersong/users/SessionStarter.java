package com.watersong.users;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.context.HttpSessionSecurityContextRepository;
import org.springframework.security.web.context.SecurityContextRepository;
import org.springframework.stereotype.Component;

/** Inicia a sessão (cookie) de um usuário; usado no login e ao fim da primeira execução. */
@Component
public class SessionStarter {

    private final SecurityContextRepository contextRepository = new HttpSessionSecurityContextRepository();

    public void start(AuthenticatedUser user, HttpServletRequest request, HttpServletResponse response) {
        AuthenticatedUser safe = user.withoutPassword();
        // novo id de sessão a cada login (evita fixação de sessão)
        if (request.getSession(false) != null) {
            request.changeSessionId();
        }
        SecurityContext context = SecurityContextHolder.createEmptyContext();
        context.setAuthentication(UsernamePasswordAuthenticationToken.authenticated(
                safe, null, safe.getAuthorities()));
        SecurityContextHolder.setContext(context);
        contextRepository.saveContext(context, request, response);
    }
}
