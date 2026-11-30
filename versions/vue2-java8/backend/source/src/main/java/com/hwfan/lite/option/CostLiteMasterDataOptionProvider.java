package com.hwfan.lite.option;

import com.costplatform.lite.extension.CostLiteMasterDataClient;
import com.costplatform.lite.extension.CostLiteOption;
import com.costplatform.lite.extension.CostLiteOptionPage;
import com.costplatform.lite.extension.CostLiteOptionProvider;
import com.costplatform.lite.extension.CostLiteOptionQuery;
import com.hwfan.common.exception.ServiceException;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

/** 将项目主数据接口的 code/label 契约适配为矩阵选项。 */
@Component
public class CostLiteMasterDataOptionProvider implements CostLiteOptionProvider {
    private final ObjectProvider<CostLiteMasterDataClient> clientProvider;

    public CostLiteMasterDataOptionProvider(ObjectProvider<CostLiteMasterDataClient> clientProvider) {
        this.clientProvider = clientProvider;
    }

    @Override
    public boolean supports(String type, String code) {
        return "BUSINESS_MASTER".equalsIgnoreCase(type) && code != null && !code.trim().isEmpty()
                && clientProvider.getIfAvailable() != null;
    }

    @Override
    public List<CostLiteOption> listCatalogs(String type) {
        if (!"BUSINESS_MASTER".equalsIgnoreCase(type)) return Collections.emptyList();
        CostLiteMasterDataClient client = clientProvider.getIfAvailable();
        if (client == null) return Collections.emptyList();
        List<CostLiteMasterDataClient.Item> catalogs = client.listCatalogs();
        if (catalogs == null) throw new ServiceException("业务主数据目录接口未返回数据");
        List<CostLiteOption> result = new ArrayList<>();
        for (CostLiteMasterDataClient.Item item : catalogs) {
            if (item == null || !hasText(item.getCode()) || !hasText(item.getLabel())) {
                throw new ServiceException("业务主数据目录必须提供编码和名称");
            }
            result.add(toOption(item));
        }
        return result;
    }

    @Override
    public CostLiteOptionPage query(CostLiteOptionQuery query) {
        CostLiteMasterDataClient client = clientProvider.getIfAvailable();
        if (client == null) throw new ServiceException("业务主数据尚未接入，请联系开发人员");
        CostLiteMasterDataClient.Page page = client.search(query.getOptionSourceCode(),
                query.getKeyword(), query.getPageNum(), query.getPageSize());
        if (page == null || page.getRows() == null || page.getTotal() == null || page.getTotal() < 0 || page.getHasMore() == null) {
            throw new ServiceException("业务主数据接口返回的分页数据无效");
        }
        List<CostLiteOption> rows = new ArrayList<>();
        for (CostLiteMasterDataClient.Item item : page.getRows()) {
            if (item == null || !hasText(item.getCode()) || !hasText(item.getLabel())) {
                throw new ServiceException("业务主数据选项必须提供编码和名称");
            }
            rows.add(toOption(item));
        }
        return new CostLiteOptionPage(rows, page.getTotal(), page.getHasMore());
    }

    private CostLiteOption toOption(CostLiteMasterDataClient.Item item) {
        CostLiteOption option = new CostLiteOption(item.getCode(), item.getLabel());
        option.setDisabled(item.isDisabled());
        return option;
    }

    private boolean hasText(String value) { return value != null && !value.trim().isEmpty(); }
}
