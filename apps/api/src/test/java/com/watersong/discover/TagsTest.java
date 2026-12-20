package com.watersong.discover;

import static org.assertj.core.api.Assertions.assertThat;

import com.watersong.playback.PlayHistory;
import org.junit.jupiter.api.Test;

class TagsTest {

    @Test
    void genreSplitsOnSeparatorsAndFoldsCaseAndAccents() {
        assertThat(Tags.genres("Rock; Pop, MPB, Samba")).containsOnlyKeys("rock", "pop", "mpb", "samba");
        assertThat(Tags.genres("Rap/Hip Hop; Axé/Forró")).containsOnlyKeys("rap/hip hop", "axe/forro");
        assertThat(Tags.genres("Róck").keySet()).containsExactly("rock");
        assertThat(Tags.genres("  Bossa Nova  ")).containsEntry("bossa nova", "Bossa Nova");
    }

    @Test
    void genreIgnoresEmptyPartsAndId3Codes() {
        assertThat(Tags.genres("(17)")).isEmpty();
        assertThat(Tags.genres("17")).isEmpty();
        assertThat(Tags.genres(" ; ,, ")).isEmpty();
        assertThat(Tags.genres(null)).isEmpty();
        assertThat(Tags.genres("(17);Rock").keySet()).containsExactly("rock");
        assertThat(Tags.genres("Rock;rock").keySet()).containsExactly("rock");
        assertThat(Tags.genres("2Pac").keySet()).containsExactly("2pac");
    }

    @Test
    void decadeUsesTrackYearThenAlbumYearWithinBounds() {
        assertThat(Tags.decade(1987, null, 2026)).isEqualTo(1980);
        assertThat(Tags.decade(null, 2004, 2026)).isEqualTo(2000);
        assertThat(Tags.decade(1991, 1975, 2026)).isEqualTo(1990);
        assertThat(Tags.decade(1899, null, 2026)).isNull();
        assertThat(Tags.decade(1900, null, 2026)).isEqualTo(1900);
        assertThat(Tags.decade(2027, null, 2026)).isEqualTo(2020);
        assertThat(Tags.decade(2028, null, 2026)).isNull();
        assertThat(Tags.decade(null, null, 2026)).isNull();
    }

    @Test
    void skipNeedsUnder30sAndUnderHalfTheDuration() {
        assertThat(PlayHistory.isSkip(10_000, 200_000L)).isTrue();
        assertThat(PlayHistory.isSkip(29_999, null)).isTrue();
        assertThat(PlayHistory.isSkip(30_000, null)).isFalse();
        assertThat(PlayHistory.isSkip(10_000, 20_000L)).isFalse(); // metade de uma faixa curta
        assertThat(PlayHistory.isSkip(9_000, 20_000L)).isTrue();
    }
}
