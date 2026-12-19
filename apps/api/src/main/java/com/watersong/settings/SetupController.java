package com.watersong.settings;

import com.watersong.library.RootsManager;
import com.watersong.users.AuthenticatedUser;
import com.watersong.users.SetupState;
import com.watersong.users.UserAccounts;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.util.List;
import java.util.Locale;
import org.springframework.http.HttpStatus;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

/** Primeira execução (só no próprio computador): perfis; as pastas entram por {@code /api/settings/roots}. */
@RestController
@RequestMapping("/api/setup")
class SetupController {

    record StateDto(boolean completed, boolean hasRoots) {
    }

    record ProfileRequest(
            @NotBlank(message = "obrigatório")
            @Pattern(regexp = "[A-Za-z0-9._-]{2,30}", message = "use 2 a 30 letras, números, ponto, hífen ou _") String username,
            @Size(max = 60, message = "no máximo 60 caracteres") String displayName,
            @NotBlank(message = "obrigatório") @Size(min = 4, max = 100, message = "de 4 a 100 caracteres") String password) {
    }

    record SetupRequest(@NotEmpty(message = "informe ao menos um perfil")
                        @Size(max = 10, message = "no máximo 10 perfis") List<@Valid ProfileRequest> profiles) {
    }

    record ProfileDto(String id, String username, String displayName) {
    }

    private final SetupState setup;
    private final UserAccounts accounts;
    private final RootsManager roots;

    SetupController(SetupState setup, UserAccounts accounts, RootsManager roots) {
        this.setup = setup;
        this.accounts = accounts;
        this.roots = roots;
    }

    @GetMapping("/state")
    StateDto state() {
        return new StateDto(setup.completed(), !roots.list().isEmpty());
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Transactional
    List<ProfileDto> complete(@Valid @RequestBody SetupRequest body) {
        if (setup.completed()) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "A configuração inicial já foi feita");
        }
        List<ProfileDto> created = body.profiles().stream().map(p -> {
            String username = p.username().toLowerCase(Locale.ROOT);
            String displayName = p.displayName() == null || p.displayName().isBlank() ? p.username() : p.displayName().trim();
            AuthenticatedUser user = accounts.create(username, displayName, p.password());
            return new ProfileDto(user.id(), user.username(), user.displayName());
        }).toList();
        setup.markCompleted();
        return created;
    }
}
