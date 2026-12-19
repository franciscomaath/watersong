package com.watersong.system;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.watersong.support.ApiTest;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;

class SystemSettingsTest extends ApiTest {

    private static final String HOST = "localhost:8090";

    @Autowired
    AutostartRegistry registry;

    @Autowired
    AppWindow window;

    @Autowired
    TraySupport tray;

    @Test
    void testsUseTheFakeSystemOnly() {
        assertThat(registry).isInstanceOf(FakeAutostartRegistry.class);
        assertThat(window).isInstanceOf(FakeAppWindow.class);
        assertThat(tray).isInstanceOf(FakeTray.class);
    }

    @Test
    void showsVersionPortDataDirAndAutostart() throws Exception {
        mvc.perform(get("/api/settings/system").header("Host", HOST).cookie(ana))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.version").value("2.0.0"))
                .andExpect(jsonPath("$.port").value(8090))
                .andExpect(jsonPath("$.autostart").value(false))
                .andExpect(jsonPath("$.installed").value(false))
                .andExpect(jsonPath("$.restartRequired").value(false))
                .andExpect(jsonPath("$.dataDir").value(DATA_DIR.toString()));
    }

    @Test
    void autostartGoesThroughTheRegistryInterface() throws Exception {
        patchJson("{\"autostart\":true}").andExpect(jsonPath("$.autostart").value(true));
        assertThat(registry.isEnabled()).isTrue();
        assertThat(((FakeAutostartRegistry) registry).command()).endsWith("--background");
        patchJson("{\"autostart\":false}").andExpect(jsonPath("$.autostart").value(false));
        assertThat(registry.isEnabled()).isFalse();
    }

    @Test
    void portChangeAsksForRestartAndIsValidated() throws Exception {
        patchJson("{\"port\":9123}").andExpect(jsonPath("$.restartRequired").value(true))
                .andExpect(jsonPath("$.port").value(8090));
        patchJson("{\"port\":80}").andExpect(status().isBadRequest());
        patchJson("{\"port\":70000}").andExpect(status().isBadRequest());
        patchJson("{\"port\":8090}").andExpect(jsonPath("$.restartRequired").value(false));
    }

    @Test
    void portOfWrongTypeIs400WithFieldError() throws Exception {
        patchJson("{\"port\":\"abc\"}").andExpect(status().isBadRequest()).andExpect(jsonPath("$.errors.port").exists());
        patchJson("{\"port\":8090.5}").andExpect(status().isBadRequest()).andExpect(jsonPath("$.errors.port").exists());
        patchJson("{\"port\":\"9000\"}").andExpect(status().isBadRequest());
        patchJson("{}").andExpect(jsonPath("$.restartRequired").value(false));
    }

    @Test
    void notAvailableOutsideTheComputer() throws Exception {
        mvc.perform(get("/api/settings/system").header("Host", "x.ts.net").cookie(ana)).andExpect(status().isForbidden());
        mvc.perform(patch("/api/settings/system").header("Host", "x.ts.net").cookie(ana)
                .contentType(MediaType.APPLICATION_JSON).content("{\"autostart\":true}")).andExpect(status().isForbidden());
        assertThat(registry.isEnabled()).isFalse();
    }

    private org.springframework.test.web.servlet.ResultActions patchJson(String json) throws Exception {
        return mvc.perform(patch("/api/settings/system").header("Host", HOST).cookie(ana)
                .contentType(MediaType.APPLICATION_JSON).content(json));
    }
}
