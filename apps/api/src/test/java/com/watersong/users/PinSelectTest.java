package com.watersong.users;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.watersong.support.ApiTest;
import com.watersong.support.Sessions;
import jakarta.servlet.http.Cookie;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.ResultActions;

/** PIN opcional de 4 dígitos (contrato §3.1): só vale no acesso remoto; local nunca pede nem bloqueia. */
class PinSelectTest extends ApiTest {

    private static final String REMOTE = "meu-pc.tail1234.ts.net";

    @Autowired
    UserAccounts accounts;
    @Autowired
    PinThrottle throttle;

    private String beto;
    private String ana;

    @BeforeEach
    void setUp() throws Exception {
        beto = Sessions.idOf(mvc, "beto");
        ana = Sessions.idOf(mvc, "ana");
        accounts.setPin(beto, "1234");
        accounts.setPin(ana, null);
        throttle.useClock(Clock.systemUTC());
    }

    @AfterEach
    void restore() {
        accounts.setPin(beto, "1234");
        accounts.setPin(ana, null);
        throttle.useClock(Clock.systemUTC());
    }

    private ResultActions remote(String body) throws Exception {
        return mvc.perform(post("/api/auth/select").header("Host", REMOTE)
                .contentType(MediaType.APPLICATION_JSON).content(body));
    }

    private String body(String userId, String pin) {
        return pin == null ? "{\"userId\":\"" + userId + "\"}" : "{\"userId\":\"" + userId + "\",\"pin\":\"" + pin + "\"}";
    }

    @Test
    void profilesListHasPinFlagAndWorksRemotely() throws Exception {
        mvc.perform(get("/api/auth/profiles").header("Host", REMOTE))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].username").value("ana"))
                .andExpect(jsonPath("$[0].hasPin").value(false))
                .andExpect(jsonPath("$[1].username").value("beto"))
                .andExpect(jsonPath("$[1].hasPin").value(true))
                .andExpect(jsonPath("$[1].pin").doesNotExist())
                .andExpect(jsonPath("$[1].pinHash").doesNotExist());
    }

    @Test
    void remoteProfileWithoutPinEntersDirectly() throws Exception {
        remote(body(ana, null)).andExpect(status().isOk()).andExpect(jsonPath("$.localAccess").value(false));
    }

    @Test
    void remoteWithCorrectPinEnters() throws Exception {
        MvcResult result = remote(body(beto, "1234")).andExpect(status().isOk())
                .andExpect(jsonPath("$.username").value("beto")).andReturn();
        Cookie cookie = result.getResponse().getCookie("SESSION");
        mvc.perform(get("/api/me").header("Host", REMOTE).cookie(cookie)).andExpect(status().isOk());
    }

    @Test
    void remoteWithMissingOrWrongPinIs401WithoutCookie() throws Exception {
        for (String pin : new String[] {null, "0000", "12", "abcd", "12345"}) {
            MvcResult r = remote(body(beto, pin)).andExpect(status().isUnauthorized())
                    .andExpect(jsonPath("$.detail").value("PIN incorreto")).andReturn();
            assertThat(r.getResponse().getCookie("SESSION")).as("pin=" + pin).isNull();
            throttle.reset(beto);
        }
    }

    @Test
    void localIgnoresPinAndNeverLocks() throws Exception {
        for (int i = 0; i < 8; i++) {
            mvc.perform(post("/api/auth/select").header("Host", "localhost:8090")
                            .contentType(MediaType.APPLICATION_JSON).content(body(beto, "0000")))
                    .andExpect(status().isOk());
        }
        mvc.perform(post("/api/auth/select").header("Host", "localhost:8090")
                        .contentType(MediaType.APPLICATION_JSON).content(body(beto, null)))
                .andExpect(status().isOk());
        // e o acesso remoto também não ficou bloqueado por isso
        remote(body(beto, "1234")).andExpect(status().isOk());
    }

    @Test
    void fiveWrongPinsLockTheProfileFor5MinutesWithRetryAfter() throws Exception {
        Instant start = Instant.parse("2030-01-01T10:00:00Z");
        throttle.useClock(Clock.fixed(start, ZoneOffset.UTC));
        for (int i = 0; i < 5; i++) {
            remote(body(beto, "0000")).andExpect(status().isUnauthorized());
        }
        // bloqueado: até o PIN certo dá 429, com Retry-After em segundos
        MvcResult locked = remote(body(beto, "1234")).andExpect(status().isTooManyRequests())
                .andExpect(jsonPath("$.status").value(429)).andReturn();
        assertThat(locked.getResponse().getHeader("Retry-After")).isEqualTo("300");
        assertThat(locked.getResponse().getCookie("SESSION")).isNull();
        // o outro perfil não é afetado
        remote(body(ana, null)).andExpect(status().isOk());

        throttle.useClock(Clock.fixed(start.plus(Duration.ofSeconds(100)), ZoneOffset.UTC));
        MvcResult still = remote(body(beto, "1234")).andExpect(status().isTooManyRequests()).andReturn();
        assertThat(still.getResponse().getHeader("Retry-After")).isEqualTo("200");

        throttle.useClock(Clock.fixed(start.plus(Duration.ofMinutes(5)), ZoneOffset.UTC));
        remote(body(beto, "1234")).andExpect(status().isOk());
    }

    @Test
    void correctPinResetsTheFailureCount() throws Exception {
        for (int round = 0; round < 3; round++) {
            for (int i = 0; i < 4; i++) {
                remote(body(beto, "0000")).andExpect(status().isUnauthorized());
            }
            remote(body(beto, "1234")).andExpect(status().isOk());
        }
    }

    @Test
    void changingThePinClearsTheLock() throws Exception {
        for (int i = 0; i < 5; i++) {
            remote(body(beto, "0000")).andExpect(status().isUnauthorized());
        }
        remote(body(beto, "1234")).andExpect(status().isTooManyRequests());
        Cookie session = Sessions.login(mvc, Sessions.ANA);
        mvc.perform(put("/api/settings/profiles/" + beto + "/pin").header("Host", "localhost:8090").cookie(session)
                        .contentType(MediaType.APPLICATION_JSON).content("{\"pin\":\"4321\"}"))
                .andExpect(status().isNoContent());
        remote(body(beto, "1234")).andExpect(status().isUnauthorized());
        remote(body(beto, "4321")).andExpect(status().isOk());
    }

    @Test
    void putPinSetsRemovesAndValidates() throws Exception {
        Cookie session = Sessions.login(mvc, Sessions.ANA);
        String url = "/api/settings/profiles/" + ana + "/pin";
        mvc.perform(put(url).header("Host", "localhost:8090").cookie(session).contentType(MediaType.APPLICATION_JSON).content("{\"pin\":\"9876\"}"))
                .andExpect(status().isNoContent());
        assertThat(jdbc.queryForObject("SELECT pin_hash FROM users WHERE id = ?", String.class, ana)).startsWith("$2");
        remote(body(ana, null)).andExpect(status().isUnauthorized());
        remote(body(ana, "9876")).andExpect(status().isOk());

        for (String bad : new String[] {"{\"pin\":\"123\"}", "{\"pin\":\"12345\"}", "{\"pin\":\"abcd\"}", "{\"pin\":1234}", "{}"}) {
            mvc.perform(put(url).header("Host", "localhost:8090").cookie(session).contentType(MediaType.APPLICATION_JSON).content(bad))
                    .andExpect(status().isBadRequest()).andExpect(jsonPath("$.errors.pin").exists());
        }
        mvc.perform(put(url).header("Host", "localhost:8090").cookie(session).contentType(MediaType.APPLICATION_JSON).content("{\"pin\":null}"))
                .andExpect(status().isNoContent());
        assertThat(jdbc.queryForObject("SELECT pin_hash FROM users WHERE id = ?", String.class, ana)).isNull();
        remote(body(ana, null)).andExpect(status().isOk());

        mvc.perform(put("/api/settings/profiles/00000000-0000-7000-8000-000000000000/pin").header("Host", "localhost:8090").cookie(session)
                        .contentType(MediaType.APPLICATION_JSON).content("{\"pin\":\"1234\"}"))
                .andExpect(status().isNotFound());
    }

    @Test
    void putPinNeedsSessionAndIsLocalOnly() throws Exception {
        String url = "/api/settings/profiles/" + beto + "/pin";
        mvc.perform(put(url).header("Host", "localhost:8090").contentType(MediaType.APPLICATION_JSON).content("{\"pin\":\"1111\"}"))
                .andExpect(status().isUnauthorized());
        Cookie session = Sessions.login(mvc, Sessions.ANA);
        mvc.perform(put(url).header("Host", REMOTE).cookie(session)
                        .contentType(MediaType.APPLICATION_JSON).content("{\"pin\":\"1111\"}"))
                .andExpect(status().isForbidden());
        remote(body(beto, "1234")).andExpect(status().isOk());
    }
}
