package com.watersong.common;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.UUID;
import org.junit.jupiter.api.Test;

class IdsTest {

    @Test
    void generatesVersion7UuidsOrderedByTime() {
        String a = Ids.uuidV7(1_700_000_000_000L);
        String b = Ids.uuidV7(1_700_000_000_001L);
        UUID parsed = UUID.fromString(a);
        assertThat(parsed.version()).isEqualTo(7);
        assertThat(parsed.variant()).isEqualTo(2);
        assertThat(a.substring(0, 13)).isLessThan(b.substring(0, 13));
        assertThat(Ids.uuidV7()).isNotEqualTo(Ids.uuidV7());
    }
}
