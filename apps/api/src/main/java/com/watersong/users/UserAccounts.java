package com.watersong.users;

import java.util.Optional;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;

/** Serviço público do módulo {@code users}: criação de perfis (usado pela primeira execução). */
@Service
public class UserAccounts {

    private final UserRepository users;
    private final PasswordEncoder encoder;

    UserAccounts(UserRepository users, PasswordEncoder encoder) {
        this.users = users;
        this.encoder = encoder;
    }

    public long count() {
        return users.count();
    }

    public boolean exists(String username) {
        return users.exists(username);
    }

    public AuthenticatedUser create(String username, String displayName, String password) {
        users.upsert(username, encoder.encode(password), displayName);
        return users.findByUsername(username).orElseThrow().withoutPassword();
    }

    public java.util.List<AuthenticatedUser> profiles() {
        return users.list();
    }

    public Optional<AuthenticatedUser> findById(String id) {
        return users.findById(id);
    }

    public Optional<AuthenticatedUser> find(String username) {
        return users.findByUsername(username).map(AuthenticatedUser::withoutPassword);
    }
}
