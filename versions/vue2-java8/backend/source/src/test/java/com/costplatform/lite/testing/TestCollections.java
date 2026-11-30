package com.costplatform.lite.testing;

import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/** Java 8 测试数据构造工具。 */
public final class TestCollections {
    private TestCollections() {
    }

    @SafeVarargs
    public static <T> List<T> list(T... values) {
        return Arrays.asList(values);
    }

    @SafeVarargs
    public static <T> Set<T> set(T... values) {
        return new LinkedHashSet<>(Arrays.asList(values));
    }

    @SuppressWarnings("unchecked")
    public static <K, V> Map<K, V> map(Object... values) {
        if (values.length % 2 != 0) {
            throw new IllegalArgumentException("键值参数数量不匹配");
        }
        Map<K, V> result = new LinkedHashMap<>();
        for (int index = 0; index < values.length; index += 2) {
            result.put((K) values[index], (V) values[index + 1]);
        }
        return result;
    }
}
