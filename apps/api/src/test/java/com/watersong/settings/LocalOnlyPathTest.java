package com.watersong.settings;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

class LocalOnlyPathTest {

    private static final String DOTS = "..";

    @Test
    void protectsSettingsAndSetupWhateverTheSpelling() {
        for (String uri : new String[] {"/api/settings/roots", "/api/settings", "/api/setup", "/api/setup/state",
                "/API/Settings/roots", "/api//settings/roots", "/api/./settings/roots",
                "/api/x/" + DOTS + "/settings/roots", "/api/settings;jsessionid=1/roots", "/api/%73ettings/roots",
                "/api/%2573ettings/roots", "/api/settings/roots/", "/api\\settings\\roots", "/api/settings%2Froots",
                "/api/%2e%2e/api/setup", "/api/settings/profiles/x/pin", "/API/Settings/Profiles/x/pin"}) {
            assertThat(LocalOnlyFilter.isLocalOnlyPath(uri)).as(uri).isTrue();
        }
    }

    @Test
    void leavesOtherRoutesAlone() {
        for (String uri : new String[] {"/api/me", "/api/tracks", "/api/auth/profiles", "/api/auth/select", "/api/auth/logout", "/api/sync/status", "/", "/index.html",
                "/assets/settings.js", "/api/library/scan"}) {
            assertThat(LocalOnlyFilter.isLocalOnlyPath(uri)).as(uri).isFalse();
        }
    }
}
