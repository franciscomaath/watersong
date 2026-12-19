package com.watersong.settings;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.watersong.support.ApiTest;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.ResultActions;

class RootsApiTest extends ApiTest {

    private static final String HOST = "localhost:8090";
    private static final String DOTS = "..";

    @Autowired
    FakeFolderPicker picker;

    private MockHttpServletRequestBuilder local(MockHttpServletRequestBuilder b) {
        return b.header("Host", HOST).cookie(ana);
    }

    private Path newDir(String name) throws IOException {
        return Files.createDirectories(DATA_DIR.getParent().resolve("extra-" + UUID.randomUUID()).resolve(name));
    }

    private Path copyAudio(Path dir, String fileName) throws IOException {
        Path source;
        try (var files = Files.walk(LIBRARY)) {
            source = files.filter(p -> p.toString().endsWith(".mp3") || p.toString().endsWith(".flac")).findFirst().orElseThrow();
        }
        String ext = source.getFileName().toString().replaceAll(".*(\\.[a-z0-9]+)$", "$1");
        Path target = dir.resolve(fileName + ext);
        Files.copy(source, target, StandardCopyOption.REPLACE_EXISTING);
        return target;
    }

    private static String json(Path dir) {
        return "{\"path\":\"%s\"}".formatted(dir.toString().replace("\\", "\\\\"));
    }

    private long addRoot(Path dir) throws Exception {
        String body = mvc.perform(local(post("/api/settings/roots")).contentType(MediaType.APPLICATION_JSON).content(json(dir)))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        return Long.parseLong(body.replaceAll(".*\"id\":(\\d+).*", "$1"));
    }

    private ResultActions tryAdd(Path dir) throws Exception {
        return mvc.perform(local(post("/api/settings/roots")).contentType(MediaType.APPLICATION_JSON).content(json(dir)));
    }

    private void waitScan(long id) throws Exception {
        long end = System.nanoTime() + 30_000_000_000L;
        Thread.sleep(100);
        while (System.nanoTime() < end) {
            String body = mvc.perform(local(get("/api/settings/roots"))).andReturn().getResponse().getContentAsString();
            if (!body.matches("(?s).*\"id\":" + id + ",[^}]*\"scanning\":true.*")) {
                return;
            }
            Thread.sleep(50);
        }
    }

    private void removeRoot(long id) throws Exception {
        // a pasta só sai quando a leitura termina (409 enquanto lê)
        long end = System.nanoTime() + 30_000_000_000L;
        int code;
        do {
            code = mvc.perform(local(delete("/api/settings/roots/" + id))).andReturn().getResponse().getStatus();
            if (code == 409) {
                Thread.sleep(50);
            }
        } while (code == 409 && System.nanoTime() < end);
        assertThat(code).isEqualTo(204);
    }

    private int tracksOf(long id) {
        return jdbc.queryForObject("SELECT count(*) FROM tracks WHERE root_id = ?", Integer.class, id);
    }

    @Test
    void listsRootsWithStatusAndCount() throws Exception {
        ensureLibrary();
        mvc.perform(local(get("/api/settings/roots")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[?(@.path=='" + LIBRARY.toString().replace("\\", "\\\\") + "')].status").value("online"))
                .andExpect(jsonPath("$[0].trackCount").isNumber());
    }

    @Test
    void addsAndScansNewFolderThenRemovesWithItsTracks() throws Exception {
        ensureLibrary();
        Path dir = newDir("Outra");
        copyAudio(dir, "faixa-um");
        long id = addRoot(dir);
        waitScan(id);
        assertThat(tracksOf(id)).isEqualTo(1);
        // lastScanAt sai em ISO-8601 UTC (BUG-012)
        mvc.perform(local(get("/api/settings/roots"))).andExpect(jsonPath("$[?(@.id==" + id + ")].lastScanAt").value(
                org.hamcrest.Matchers.contains(org.hamcrest.Matchers.matchesPattern("\\d{4}-\\d{2}-\\d{2}T.*Z"))));
        removeRoot(id);
        assertThat(tracksOf(id)).isZero();
        assertThat(jdbc.queryForObject("SELECT count(*) FROM library_roots WHERE id = ?", Integer.class, id)).isZero();
        assertThat(Files.exists(dir)).isTrue(); // nunca apaga arquivos do disco
        mvc.perform(local(delete("/api/settings/roots/" + id))).andExpect(status().isNotFound());
    }

    @Test
    void rejectsNestedEqualAndContainingFolders() throws Exception {
        ensureLibrary();
        Path parent = newDir("Pai");
        Path child = Files.createDirectories(parent.resolve("filho"));
        long parentId = addRoot(parent);
        waitScan(parentId);
        tryAdd(child).andExpect(status().isConflict());
        tryAdd(parent).andExpect(status().isConflict());
        tryAdd(child.resolve(DOTS)).andExpect(status().isConflict());
        tryAdd(LIBRARY.resolve("sub-que-nao-existe")).andExpect(status().isBadRequest());
        removeRoot(parentId);
        long childId = addRoot(child);
        tryAdd(parent).andExpect(status().isConflict()); // contÃ©m a outra
        removeRoot(childId);
    }

    @Test
    void rejectsRelativeAndBlankPaths() throws Exception {
        mvc.perform(local(post("/api/settings/roots")).contentType(MediaType.APPLICATION_JSON).content("{\"path\":\"musica\"}"))
                .andExpect(status().isBadRequest());
        mvc.perform(local(post("/api/settings/roots")).contentType(MediaType.APPLICATION_JSON).content("{\"path\":\" \"}"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void offlineFolderKeepsDataAndComesBack() throws Exception {
        ensureLibrary();
        Path dir = newDir("Pendrive");
        copyAudio(dir, "faixa-offline");
        long id = addRoot(dir);
        waitScan(id);
        assertThat(tracksOf(id)).isEqualTo(1);

        Path moved = dir.resolveSibling("Pendrive-fora");
        Files.move(dir, moved);
        mvc.perform(local(get("/api/settings/roots")))
                .andExpect(jsonPath("$[?(@.id==" + id + ")].status").value("offline"));
        assertThat(tracksOf(id)).isEqualTo(1); // nada Ã© apagado

        Files.move(moved, dir);
        mvc.perform(local(get("/api/settings/roots")))
                .andExpect(jsonPath("$[?(@.id==" + id + ")].status").value("online"));
        removeRoot(id);
    }

    @Test
    void rescanRemovesVanishedFiles() throws Exception {
        ensureLibrary();
        Path dir = newDir("Muda");
        Path a = copyAudio(dir, "faixa-a");
        copyAudio(dir, "faixa-b");
        long id = addRoot(dir);
        waitScan(id);
        assertThat(tracksOf(id)).isEqualTo(2);
        Files.delete(a);
        mvc.perform(local(post("/api/settings/roots/" + id + "/scan"))).andExpect(status().isAccepted())
                .andExpect(jsonPath("$.state").exists());
        waitScan(id);
        assertThat(tracksOf(id)).isEqualTo(1);
        removeRoot(id);
    }

    @Test
    void pickerReturnsFolderOrNoContentOrErrors() throws Exception {
        Path chosen = newDir("Escolhida");
        picker.willPick(chosen);
        mvc.perform(local(post("/api/settings/roots/pick")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.path").value(chosen.toString()));
        picker.willPick(null);
        mvc.perform(local(post("/api/settings/roots/pick"))).andExpect(status().isNoContent());
        picker.willBeBusy(true);
        mvc.perform(local(post("/api/settings/roots/pick"))).andExpect(status().isConflict());
        picker.willBeBusy(false);
    }

    @Test
    void nonLocalRequestsGet403EvenWithoutSession() throws Exception {
        String[] paths = {"/api/settings/roots", "/api/settings/roots/1", "/api/settings/system", "/api/setup/state", "/api/setup",
                "/API/settings/roots", "/api//settings/roots", "/api/x/" + DOTS + "/settings/roots", "/api/%73ettings/roots",
                "/api/settings;a=b/roots"};
        for (String path : paths) {
            mvc.perform(get(path).header("Host", "meu-pc.tail1234.ts.net")).andExpect(status().isForbidden())
                    .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON));
            mvc.perform(get(path).header("Host", "meu-pc.tail1234.ts.net").cookie(ana)).andExpect(status().isForbidden());
            mvc.perform(get(path)).andExpect(status().isForbidden());
        }
        mvc.perform(post("/api/settings/roots/pick").header("Host", "meu-pc.tail1234.ts.net").cookie(ana))
                .andExpect(status().isForbidden());
    }

    @Test
    void proxyAndTailscaleHeadersAreRefusedEvenOnLocalhost() throws Exception {
        String[][] headers = {{"X-Forwarded-For", "100.64.0.9"}, {"X-Forwarded-Host", "x.ts.net"}, {"X-Forwarded-Proto", "https"},
                {"Forwarded", "for=100.64.0.9"}, {"X-Real-IP", "100.64.0.9"}, {"Tailscale-User-Login", "a@b.c"},
                {"tailscale-user-name", "A"}, {"Tailscale-Funnel-Request", "?1"}};
        for (String[] h : headers) {
            mvc.perform(get("/api/settings/roots").header("Host", HOST).header(h[0], h[1]).cookie(ana))
                    .andExpect(status().isForbidden());
            mvc.perform(get("/api/settings/roots").header("Host", HOST).header(h[0], h[1]))
                    .andExpect(status().isForbidden());
        }
    }

    @Test
    void localWithoutSessionIs401NotForbidden() throws Exception {
        mvc.perform(get("/api/settings/roots").header("Host", HOST)).andExpect(status().isUnauthorized());
    }

    @Test
    void otherApiRoutesStayAvailableFromOutside() throws Exception {
        mvc.perform(get("/api/me").header("Host", "meu-pc.tail1234.ts.net").cookie(ana)).andExpect(status().isOk());
        mvc.perform(get("/api/sync/status").header("Host", "meu-pc.tail1234.ts.net").cookie(ana))
                .andExpect(status().isOk()).andExpect(jsonPath("$.state").value("disabled"));
    }

    @Test
    void setupAfterCompletionIs409() throws Exception {
        mvc.perform(get("/api/setup/state").header("Host", HOST)).andExpect(status().isOk())
                .andExpect(jsonPath("$.completed").value(true));
        mvc.perform(post("/api/setup").header("Host", HOST).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"roots\":[{\"path\":\"C:\\\\x\"}],\"profiles\":[{\"username\":\"novo\",\"password\":\"abcdef\"}]}"))
                .andExpect(status().isConflict());
    }
}
