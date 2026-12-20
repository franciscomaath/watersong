package com.watersong.settings;

import com.watersong.common.ValidationFailedException;
import com.watersong.library.LibraryScanService;
import com.watersong.library.RootsManager;
import com.watersong.library.ScanStatusDto;
import com.watersong.users.AuthenticatedUser;
import com.watersong.users.SessionStarter;
import com.watersong.users.SetupState;
import com.watersong.users.UserAccounts;
import com.watersong.users.UserDto;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.springframework.http.HttpStatus;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

/**
 * Primeira execução (contrato §3.8, só no próprio computador): cria as pastas e os perfis, marca a configuração
 * como concluída, abre a sessão do primeiro perfil e dispara a leitura.
 */
@RestController
@RequestMapping("/api/setup")
class SetupController {

    record StateDto(boolean completed, boolean hasRoots, boolean hasProfiles) {
    }

    record RootRequest(@NotBlank(message = "obrigatório") String path, String label) {
    }

    record ProfileRequest(
            @NotBlank(message = "obrigatório")
            @Pattern(regexp = "[a-z0-9._-]{3,32}", message = "use 3 a 32 letras minúsculas, números, ponto, hífen ou _") String username,
            @Size(max = 60, message = "no máximo 60 caracteres") String displayName,
            @tools.jackson.databind.annotation.JsonDeserialize(using = com.watersong.common.StrictTextDeserializer.class)
            @Pattern(regexp = "\\d{4}", message = "o PIN deve ter exatamente 4 dígitos") String pin) {
    }

    record SetupRequest(
            @NotEmpty(message = "informe ao menos uma pasta") List<@Valid RootRequest> roots,
            @NotEmpty(message = "informe ao menos um perfil")
            @Size(max = 2, message = "no máximo 2 perfis") List<@Valid ProfileRequest> profiles) {
    }

    record SetupResult(UserDto user, ScanStatusDto scan) {
    }

    private final SetupState setup;
    private final UserAccounts accounts;
    private final RootsManager roots;
    private final LibraryScanService scans;
    private final SessionStarter sessions;
    private final TransactionTemplate tx;

    SetupController(SetupState setup, UserAccounts accounts, RootsManager roots, LibraryScanService scans,
            SessionStarter sessions, TransactionTemplate tx) {
        this.setup = setup;
        this.accounts = accounts;
        this.roots = roots;
        this.scans = scans;
        this.sessions = sessions;
        this.tx = tx;
    }

    @GetMapping("/state")
    StateDto state() {
        return new StateDto(setup.completed(), !roots.list().isEmpty(), accounts.count() > 0);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.ACCEPTED)
    SetupResult complete(@Valid @RequestBody SetupRequest body, HttpServletRequest request,
            HttpServletResponse response) {
        if (setup.completed()) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "A configuração inicial já foi feita");
        }
        Map<String, String> errors = new LinkedHashMap<>();
        Set<String> seen = new HashSet<>();
        for (int i = 0; i < body.profiles().size(); i++) {
            if (!seen.add(body.profiles().get(i).username())) {
                errors.put("profiles[" + i + "].username", "já usado por outro perfil");
            }
        }
        roots.check(body.roots().stream().map(RootRequest::path).toList())
                .forEach((index, message) -> errors.put("roots[" + index + "].path", message));
        if (!errors.isEmpty()) {
            throw new ValidationFailedException(errors);
        }

        // perfis e marca de conclusão juntos; as pastas depois, já com o banco confirmado (o scan lê do banco)
        List<AuthenticatedUser> created = tx.execute(status -> {
            List<AuthenticatedUser> users = new ArrayList<>();
            for (ProfileRequest p : body.profiles()) {
                String displayName = p.displayName() == null || p.displayName().isBlank()
                        ? p.username() : p.displayName().trim();
                users.add(accounts.create(p.username(), displayName, p.pin()));
            }
            setup.markCompleted();
            return users;
        });
        for (RootRequest root : body.roots()) {
            roots.add(root.path(), root.label());
        }
        AuthenticatedUser first = created.get(0);
        sessions.start(first, request, response);
        return new SetupResult(UserDto.of(first, true), scans.status());
    }
}
