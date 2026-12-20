package com.watersong.users;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.stereotype.Component;

/**
 * Limite de tentativas de PIN por perfil (só acesso remoto): 5 erros seguidos bloqueiam o perfil por 5 minutos.
 * Fica em memória: reiniciar o app zera o bloqueio.
 */
@Component
class PinThrottle {

    static final int MAX_FAILURES = 5;
    static final Duration LOCK = Duration.ofMinutes(5);

    private record State(int failures, Instant lockedUntil) {
    }

    private final Map<String, State> states = new ConcurrentHashMap<>();
    private volatile Clock clock = Clock.systemUTC();

    void useClock(Clock clock) {
        this.clock = clock;
    }

    /** @return segundos até poder tentar de novo, ou 0 se não está bloqueado */
    long lockedSeconds(String userId) {
        State state = states.get(userId);
        if (state == null || state.lockedUntil() == null) {
            return 0;
        }
        Duration left = Duration.between(clock.instant(), state.lockedUntil());
        if (left.isNegative() || left.isZero()) {
            states.remove(userId);
            return 0;
        }
        return Math.max(1, (left.toMillis() + 999) / 1000);
    }

    void failure(String userId) {
        states.compute(userId, (id, old) -> {
            int failures = (old == null ? 0 : old.failures()) + 1;
            return failures >= MAX_FAILURES ? new State(failures, clock.instant().plus(LOCK)) : new State(failures, null);
        });
    }

    void reset(String userId) {
        states.remove(userId);
    }
}
