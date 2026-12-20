package com.watersong.system;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

class AwtTrayIconTest {

    @Test
    void alwaysHasAnIconEvenWithoutTheWebBuild() {
        assertThat(AwtTray.image()).isNotNull();
        assertThat(AwtTray.drawnDrop().getWidth()).isEqualTo(32);
    }
}
