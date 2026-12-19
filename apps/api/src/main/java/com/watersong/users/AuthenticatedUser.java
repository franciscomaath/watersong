package com.watersong.users;

import java.io.Serializable;
import java.util.Collection;
import java.util.List;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.userdetails.UserDetails;

/**
 * Usuário logado, guardado na sessão. Outros módulos o recebem com
 * {@code @AuthenticationPrincipal AuthenticatedUser user} e usam {@link #id()} (UUID).
 */
public record AuthenticatedUser(String id, String username, String displayName, String passwordHash)
        implements UserDetails, Serializable {

    private static final long serialVersionUID = 2L;

    @Override
    public Collection<? extends GrantedAuthority> getAuthorities() {
        return List.of(new SimpleGrantedAuthority("ROLE_USER"));
    }

    @Override
    public String getPassword() {
        return passwordHash;
    }

    @Override
    public String getUsername() {
        return username;
    }

    /** Remove o hash da sessão depois do login. */
    AuthenticatedUser withoutPassword() {
        return new AuthenticatedUser(id, username, displayName, null);
    }
}
