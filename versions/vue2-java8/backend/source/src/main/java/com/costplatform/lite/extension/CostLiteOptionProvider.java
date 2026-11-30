package com.costplatform.lite.extension;

import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.List;

/**
 * Optional host-side adapter for business dictionaries and large business
 * master data. The lightweight platform never copies those tables into its
 * own dictionary table.
 */
public interface CostLiteOptionProvider {
    /** Higher priority providers run first. */
    default int getPriority() {
        return 100;
    }

    boolean supports(String optionSourceType, String optionSourceCode);

    CostLiteOptionPage query(CostLiteOptionQuery query);

    /** Optional catalog picker for business dictionary types. */
    default List<CostLiteOption> listCatalogs(String optionSourceType) {
        return Collections.emptyList();
    }

    /** Sort providers by priority. */
    static List<CostLiteOptionProvider> orderByPriority(List<CostLiteOptionProvider> providers) {
        List<CostLiteOptionProvider> ordered = new ArrayList<>();
        if (providers != null) {
            for (CostLiteOptionProvider provider : providers) {
                if (provider != null) ordered.add(provider);
            }
        }
        Collections.sort(ordered, new Comparator<CostLiteOptionProvider>() {
            @Override
            public int compare(CostLiteOptionProvider left, CostLiteOptionProvider right) {
                return Integer.compare(right.getPriority(), left.getPriority());
            }
        });
        return Collections.unmodifiableList(ordered);
    }
}
