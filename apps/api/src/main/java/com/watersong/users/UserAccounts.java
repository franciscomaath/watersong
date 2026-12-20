package com.watersong.users;

import java.util.List;
import java.util.Optional;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;

/** Serviço público do módulo {@code users}: perfis e PIN (usado pela primeira execução e pelo login). */
@Service
public class UserAccounts {

    private final UserRepository users;
    private final PasswordEncoder encoder;
    private final PinThrottle throttle;

    UserAccounts(UserRepository users, PasswordEncoder encoder, PinThrottle throttle) {
        this.users = users;
        this.encoder = encoder;
        this.throttle = throttle;
    }

    public long count() {
        return users.count();
    }

    public boolean exists(String username) {
        return users.exists(username);
    }

    /** @param pin 4 dígitos, ou {@code null} para perfil sem PIN */
    public AuthenticatedUser create(String username, String displayName, String pin) {
        users.upsert(username, pin == null ? null : encoder.encode(pin), displayName);
        return users.findByUsername(username).orElseThrow();
    }

    public List<ProfileInfo> profiles() {
        return users.list();
    }

    public Optional<AuthenticatedUser> findById(String id) {
        return users.findById(id);
    }

    public Optional<AuthenticatedUser> find(String username) {
        return users.findByUsername(username);
    }

    /** Define (ou, com {@code null}, remove) o PIN e zera o bloqueio. @return {@code false} se o perfil não existe */
    public boolean setPin(String id, String pin) {
        boolean found = users.setPin(id, pin == null ? null : encoder.encode(pin));
        if (found) {
            throttle.reset(id);
        }
        return found;
    }

    boolean hasPin(String id) {
        return users.pinHash(id).isPresent();
    }

    boolean pinMatches(String id, String pin) {
        return pin != null && pin.matches("\\d{4}")
                && users.pinHash(id).map(hash -> encoder.matches(pin, hash)).orElse(false);
    }

    PinThrottle throttle() {
        return throttle;
    }
}
