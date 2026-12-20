package com.watersong.users;

import com.watersong.common.LocalRequest;
import com.watersong.common.ValidationFailedException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.servlet.http.HttpSession;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.ErrorResponseException;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

/** Perfil + PIN opcional (contrato §3.1). No próprio computador nunca se pede PIN; no acesso remoto, só se o perfil tem. */
@RestController
class AuthController {

    record ProfileDto(String id, String username, String displayName, boolean hasPin) {
    }

    record SelectRequest(@NotBlank(message = "não pode ser vazio") String userId, String pin) {
    }

    private final SessionStarter sessions;
    private final UserAccounts accounts;
    private final PinThrottle throttle;

    AuthController(SessionStarter sessions, UserAccounts accounts, PinThrottle throttle) {
        this.sessions = sessions;
        this.accounts = accounts;
        this.throttle = throttle;
    }

    /** Aberto (local e remoto): seletor "Quem está ouvindo?". */
    @GetMapping("/api/auth/profiles")
    List<ProfileDto> profiles() {
        return accounts.profiles().stream()
                .map(p -> new ProfileDto(p.id(), p.username(), p.displayName(), p.hasPin())).toList();
    }

    /**
     * Entra como o perfil escolhido. Local: o PIN é ignorado. Remoto com PIN: 4 dígitos, 401 se faltar ou errar;
     * o 5º erro seguido bloqueia o perfil por 5 minutos (as tentativas seguintes dão 429 com Retry-After).
     */
    @PostMapping("/api/auth/select")
    UserDto select(@Valid @RequestBody SelectRequest body, HttpServletRequest request, HttpServletResponse response) {
        String id = body.userId().trim();
        try {
            UUID.fromString(id);
        } catch (IllegalArgumentException e) {
            throw new ValidationFailedException(Map.of("userId", "informe o id do perfil (UUID)"));
        }
        AuthenticatedUser user = accounts.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Perfil não existe"));
        boolean local = LocalRequest.isLocal(request);
        if (!local && accounts.hasPin(id)) {
            long locked = throttle.lockedSeconds(id);
            if (locked > 0) {
                ProblemDetail problem = ProblemDetail.forStatusAndDetail(HttpStatus.TOO_MANY_REQUESTS,
                        "Muitas tentativas. Tente de novo em alguns minutos");
                ErrorResponseException tooMany = new ErrorResponseException(HttpStatus.TOO_MANY_REQUESTS, problem, null);
                tooMany.getHeaders().set("Retry-After", Long.toString(locked));
                throw tooMany;
            }
            if (body.pin() == null) {
                throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "PIN incorreto");
            }
            if (!accounts.pinMatches(id, body.pin())) {
                throttle.failure(id);
                throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "PIN incorreto");
            }
            throttle.reset(id);
        }
        sessions.start(user, request, response);
        return UserDto.of(user, local);
    }

    @PostMapping("/api/auth/logout")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void logout(HttpServletRequest request) {
        HttpSession session = request.getSession(false);
        if (session != null) {
            session.invalidate();
        }
        SecurityContextHolder.clearContext();
    }

    @GetMapping("/api/me")
    UserDto me(@AuthenticationPrincipal AuthenticatedUser user, HttpServletRequest request) {
        return UserDto.of(user, LocalRequest.isLocal(request));
    }
}
