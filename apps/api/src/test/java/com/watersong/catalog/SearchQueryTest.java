package com.watersong.catalog;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

class SearchQueryTest {

    @Test
    void splitsIntoFoldedWordsAndBuildsPrefixExpression() {
        SearchQuery q = SearchQuery.parse("  Iron   MAIDEN ");
        assertThat(q.tokens()).containsExactly("iron", "maiden");
        assertThat(q.ftsExpression()).isEqualTo("\"iron\"* AND \"maiden\"*");
        assertThat(SearchQuery.parse("João").tokens()).containsExactly("joao");
        assertThat(SearchQuery.parse("AC/DC \"x\" (live)").tokens()).containsExactly("ac", "dc", "x", "live");
    }

    @Test
    void symbolsOnlyGiveEmptyQuery() {
        assertThat(SearchQuery.parse("%_*\"'-").isEmpty()).isTrue();
    }

    @Test
    void editDistanceCountsInsertDeleteReplaceAndSwap() {
        assertThat(SearchVocabulary.distance("coreteza", "correnteza", 3)).isEqualTo(2);
        assertThat(SearchVocabulary.distance("maiden", "madien", 3)).isEqualTo(1);
        assertThat(SearchVocabulary.distance("iron", "irom", 3)).isEqualTo(1);
        assertThat(SearchVocabulary.distance("abc", "xyzxyz", 1)).isGreaterThan(1);
    }
}
