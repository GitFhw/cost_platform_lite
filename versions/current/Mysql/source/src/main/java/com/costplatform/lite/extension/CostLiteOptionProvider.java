package com.costplatform.lite.extension;

import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.List;

/**
 * Optional host-side adapter for business dictionaries and large business
 * master data.
 *
 * <p>The lightweight platform never copies the host table into its own
 * dictionary table. The host decides how {@code optionSourceCode} is routed
 * to a dictionary service or a paginated master-data query.</p>
 */
public interface CostLiteOptionProvider {
    /** Higher priority providers run first. */
    default int getPriority() {
        return 100;
    }

    /**
     * Whether this provider owns the requested option catalog.
     *
     * @param optionSourceType BUSINESS_DICT or BUSINESS_MASTER
     * @param optionSourceCode host-defined dictionary/table catalog code
     * @return true when this provider can serve the catalog
     */
    boolean supports(String optionSourceType, String optionSourceCode);

    /**
     * Query options for the maintenance UI.
     *
     * @param query normalized variable and paging information
     * @return selectable option page
     */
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
