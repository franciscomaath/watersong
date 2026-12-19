package com.watersong.users;

import com.watersong.common.LocalRequest;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.servlet.http.HttpSession;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import org.springframework.http.HttpStatus;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.AuthenticationException;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
class AuthController {

    record LoginRequest(@NotBlank(message = "não pode ser vazio") String username,
                        @NotBlank(message = "não pode ser vazio") String password) {
    }

    private final AuthenticationManager authenticationManager;
    private final SessionStarter sessions;
    private final UserAccounts accounts;

    AuthController(AuthenticationManager authenticationManager, SessionStarter sessions, UserAccounts accounts) {
        this.authenticationManager = authenticationManager;
        this.sessions = sessions;
        this.accounts = accounts;
    }

    @PostMapping("/api/auth/login")
    UserDto login(@Valid @RequestBody LoginRequest body, HttpServletRequest request, HttpServletResponse response) {
        Authentication authentication;
        try {
            authentication = authenticationManager.authenticate(
                    UsernamePasswordAuthenticationToken.unauthenticated(body.username().trim(), body.password()));
        } catch (AuthenticationException e) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Usuário ou senha inválidos");
        }
        AuthenticatedUser user = (AuthenticatedUser) authentication.getPrincipal();
        sessions.start(user, request, response);
        return UserDto.of(user, LocalRequest.isLocal(request));
    }

    record ProfileDto(String id, String username, String displayName) {
    }

    record SelectRequest(@NotBlank(message = "não pode ser vazio") String userId) {
    }

    /** Só local (LocalOnlyFilter): seletor "Quem está ouvindo?", sem senha. */
    @GetMapping("/api/auth/profiles")
    java.util.List<ProfileDto> profiles() {
        return accounts.profiles().stream().map(u -> new ProfileDto(u.id(), u.username(), u.displayName())).toList();
    }

    /** Só local (LocalOnlyFilter): entra como o perfil escolhido, sem senha. */
    @PostMapping("/api/auth/select")
    UserDto select(@Valid @RequestBody SelectRequest body, HttpServletRequest request, HttpServletResponse response) {
        String id = body.userId().trim();
        try {
            java.util.UUID.fromString(id);
        } catch (IllegalArgumentException e) {
            throw new com.watersong.common.ValidationFailedException(java.util.Map.of("userId", "informe o id do perfil (UUID)"));
        }
        AuthenticatedUser user = accounts.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Perfil não existe"));
        sessions.start(user, request, response);
        return UserDto.of(user, LocalRequest.isLocal(request));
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
