package com.watersong.users;

import com.watersong.common.ValidationFailedException;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

/** Define ou remove o PIN de um perfil (rota de /api/settings: só no próprio computador, com sessão). */
@RestController
class ProfilePinController {

    private final UserAccounts accounts;

    ProfilePinController(UserAccounts accounts) {
        this.accounts = accounts;
    }

    @PutMapping("/api/settings/profiles/{id}/pin")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void setPin(@PathVariable String id, @RequestBody Map<String, Object> body) {
        if (!body.containsKey("pin")) {
            throw new ValidationFailedException(Map.of("pin", "obrigatório (4 dígitos, ou null para remover)"));
        }
        Object pin = body.get("pin");
        if (pin != null && !(pin instanceof String s && s.matches("\\d{4}"))) {
            throw new ValidationFailedException(Map.of("pin", "o PIN deve ter exatamente 4 dígitos"));
        }
        try {
            UUID.fromString(id);
        } catch (IllegalArgumentException e) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Perfil não existe");
        }
        if (!accounts.setPin(id, (String) pin)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Perfil não existe");
        }
    }
}
