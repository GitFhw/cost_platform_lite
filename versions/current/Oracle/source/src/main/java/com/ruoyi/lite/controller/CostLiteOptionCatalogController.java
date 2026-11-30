package com.ruoyi.lite.controller;

import com.ruoyi.common.core.domain.AjaxResult;
import com.ruoyi.common.exception.ServiceException;
import com.ruoyi.common.utils.StringUtils;
import com.costplatform.lite.extension.CostLiteOption;
import com.costplatform.lite.extension.CostLiteOptionPage;
import com.costplatform.lite.extension.CostLiteOptionProvider;
import com.costplatform.lite.extension.CostLiteOptionQuery;
import com.ruoyi.lite.config.CostLiteProperties;
import com.ruoyi.lite.web.CostLiteControllerSupport;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/** 提供宿主已接入的业务字典和主数据目录。 */
@RestController
@RequestMapping("/cost/variable/options/catalogs")
public class CostLiteOptionCatalogController extends CostLiteControllerSupport {
    private final List<CostLiteOptionProvider> optionProviders;

    public CostLiteOptionCatalogController(CostLiteProperties properties,
                                           List<CostLiteOptionProvider> optionProviders) {
        super(properties);
        this.optionProviders = CostLiteOptionProvider.orderByPriority(optionProviders);
    }

    @GetMapping
    public AjaxResult list(@RequestParam(value = "optionSourceType", required = false) String optionSourceType) {
        List<Map<String, Object>> result = new ArrayList<>();
        String requestedType = normalize(optionSourceType);
        List<String> catalogTypes = new ArrayList<>();
        if (requestedType.isEmpty()) {
            catalogTypes.add("BUSINESS_DICT");
            catalogTypes.add("BUSINESS_MASTER");
        } else if ("BUSINESS_DICT".equals(requestedType) || "BUSINESS_MASTER".equals(requestedType)) {
            catalogTypes.add(requestedType);
        }
        for (String catalogType : catalogTypes) {
            for (CostLiteOptionProvider provider : optionProviders) {
                if (provider == null) continue;
                List<CostLiteOption> catalogs = provider.listCatalogs(catalogType);
                if (catalogs == null) continue;
                for (CostLiteOption catalog : catalogs) {
                    if (catalog == null || !hasText(catalog.getValue())) continue;
                    if (containsCatalog(result, catalogType, catalog.getValue())) continue;
                    Map<String, Object> row = new LinkedHashMap<>();
                    row.put("code", catalog.getValue());
                    row.put("name", StringUtils.defaultIfEmpty(catalog.getLabel(), catalog.getValue()));
                    row.put("optionSourceType", catalogType);
                    result.add(row);
                }
            }
        }
        result.sort(Comparator.comparing(row -> String.valueOf(row.get("name")), String.CASE_INSENSITIVE_ORDER));
        return success(result);
    }

    @GetMapping("/{catalogCode}/options")
    public AjaxResult preview(@PathVariable("catalogCode") String catalogCode,
                              @RequestParam(value = "optionSourceType", required = false) String optionSourceType,
                              @RequestParam(value = "keyword", required = false, defaultValue = "") String keyword,
                              @RequestParam(value = "pageNum", required = false, defaultValue = "1") Integer pageNum,
                              @RequestParam(value = "pageSize", required = false, defaultValue = "20") Integer pageSize) {
        CostLiteOptionQuery query = new CostLiteOptionQuery();
        query.setOptionSourceCode(catalogCode);
        String requestedType = normalize(optionSourceType);
        query.setOptionSourceType(!requestedType.isEmpty() ? requestedType : "BUSINESS_DICT");
        query.setKeyword(StringUtils.trim(keyword));
        query.setPageNum(Math.max(1, pageNum == null ? 1 : pageNum));
        query.setPageSize(Math.min(100, Math.max(1, pageSize == null ? 20 : pageSize)));
        for (CostLiteOptionProvider provider : optionProviders) {
            if (provider != null && provider.supports(query.getOptionSourceType(), catalogCode)) {
                CostLiteOptionPage result = provider.query(query);
                if (result == null) {
                    throw new ServiceException("业务选项适配器未返回结果：" + catalogCode);
                }
                return success(result);
            }
        }
        return error("业务选项目录尚未接入，请联系开发人员");
    }

    private String normalize(String value) {
        return value == null ? "" : value.trim().toUpperCase(Locale.ROOT);
    }

    private boolean containsCatalog(List<Map<String, Object>> rows, String type, String code) {
        for (Map<String, Object> row : rows) {
            if (normalize(String.valueOf(row.get("optionSourceType"))).equals(normalize(type))
                    && normalize(String.valueOf(row.get("code"))).equals(normalize(code))) return true;
        }
        return false;
    }

    private boolean hasText(String value) {
        return value != null && !value.trim().isEmpty();
    }
}
