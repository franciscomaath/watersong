package com.watersong.settings;

import com.watersong.library.LibraryScanService;
import com.watersong.library.RootsManager;
import com.watersong.library.ScanStatusDto;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import java.net.URI;
import java.nio.file.Path;
import java.util.List;
import java.util.Optional;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

/** Pastas de música (só no próprio computador; ver {@link LocalOnlyFilter}). */
@RestController
@RequestMapping("/api/settings/roots")
class RootsController {

    record AddRootRequest(@NotBlank(message = "obrigatório") String path, String label) {
    }

    record PickedFolder(String path) {
    }

    private final RootsManager roots;
    private final FolderPicker picker;
    private final LibraryScanService scans;

    RootsController(RootsManager roots, FolderPicker picker, LibraryScanService scans) {
        this.scans = scans;
        this.roots = roots;
        this.picker = picker;
    }

    @GetMapping
    List<RootsManager.RootInfo> list() {
        return roots.list();
    }

    @PostMapping
    ResponseEntity<RootsManager.RootInfo> add(@Valid @RequestBody AddRootRequest body) {
        RootsManager.RootInfo root = roots.add(body.path(), body.label());
        return ResponseEntity.created(URI.create("/api/settings/roots/" + root.id())).body(root);
    }

    /** Abre o seletor nativo. 200 {path}; 204 se cancelou; 409 se já está aberto; 503 se não abre. */
    @PostMapping("/pick")
    ResponseEntity<PickedFolder> pick() {
        try {
            Optional<Path> chosen = picker.pick();
            return chosen.map(p -> ResponseEntity.ok(new PickedFolder(p.toString())))
                    .orElseGet(() -> ResponseEntity.noContent().build());
        } catch (FolderPicker.BusyException e) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, e.getMessage());
        } catch (FolderPicker.UnavailableException e) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, e.getMessage());
        }
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void remove(@PathVariable long id) {
        roots.remove(id);
    }

    @PostMapping("/{id}/scan")
    @ResponseStatus(HttpStatus.ACCEPTED)
    ScanStatusDto scan(@PathVariable long id) {
        roots.scan(id);
        return scans.status();
    }
}
