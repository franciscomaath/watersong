package com.watersong.common;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.ArrayList;
import java.util.List;
import java.util.Random;
import org.junit.jupiter.api.Test;

class FractionalIndexTest {

    @Test
    void appendsKeepIncreasing() {
        String key = FractionalIndex.between(null, null);
        for (int i = 0; i < 500; i++) {
            String next = FractionalIndex.between(key, null);
            assertThat(next).isGreaterThan(key);
            assertThat(next).doesNotEndWith("0");
            key = next;
        }
    }

    @Test
    void insertsAtFrontAndBetween() {
        String first = FractionalIndex.between(null, null);
        String front = FractionalIndex.between(null, first);
        assertThat(front).isLessThan(first);
        String mid = FractionalIndex.between(front, first);
        assertThat(mid).isGreaterThan(front).isLessThan(first);
    }

    @Test
    void randomInsertionsKeepOrderAndNeverCollide() {
        Random random = new Random(42);
        List<String> list = new ArrayList<>();
        for (int i = 0; i < 2000; i++) {
            int at = list.isEmpty() ? 0 : random.nextInt(list.size() + 1);
            String before = at == 0 ? null : list.get(at - 1);
            String after = at == list.size() ? null : list.get(at);
            String key = FractionalIndex.between(before, after);
            if (before != null) {
                assertThat(key).isGreaterThan(before);
            }
            if (after != null) {
                assertThat(key).isLessThan(after);
            }
            assertThat(key).doesNotEndWith("0");
            list.add(at, key);
        }
        List<String> sorted = new ArrayList<>(list);
        sorted.sort(String::compareTo);
        assertThat(sorted).isEqualTo(list).doesNotHaveDuplicates();
    }

    @Test
    void repeatedInsertionAtTheSameSpotWorks() {
        String a = FractionalIndex.between(null, null);
        String b = FractionalIndex.between(a, null);
        for (int i = 0; i < 200; i++) {
            b = FractionalIndex.between(a, b);
            assertThat(b).isGreaterThan(a);
        }
    }

    @Test
    void rejectsWrongOrder() {
        assertThatThrownBy(() -> FractionalIndex.between("b", "a")).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> FractionalIndex.between("a", "a")).isInstanceOf(IllegalArgumentException.class);
    }
}
