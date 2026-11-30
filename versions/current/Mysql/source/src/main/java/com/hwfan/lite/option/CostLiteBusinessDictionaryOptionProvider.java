package com.hwfan.lite.option;

import com.costplatform.lite.extension.CostLiteBusinessDictionaryClient;
import com.costplatform.lite.extension.CostLiteOption;
import com.costplatform.lite.extension.CostLiteOptionPage;
import com.costplatform.lite.extension.CostLiteOptionProvider;
import com.costplatform.lite.extension.CostLiteOptionQuery;
import com.hwfan.common.exception.ServiceException;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/** 按字典类型向项目适配器查询完整字典项。 */
@Component
public class CostLiteBusinessDictionaryOptionProvider implements CostLiteOptionProvider {
    private static final int MATRIX_OPTION_LIMIT = 100;
    private final ObjectProvider<CostLiteBusinessDictionaryClient> clients;

    public CostLiteBusinessDictionaryOptionProvider(ObjectProvider<CostLiteBusinessDictionaryClient> clients) {
        this.clients = clients;
    }

    @Override
    public boolean supports(String type, String code) {
        return "BUSINESS_DICT".equalsIgnoreCase(type) && code != null && !code.trim().isEmpty()
                && clients.getIfAvailable() != null;
    }

    @Override
    public CostLiteOptionPage query(CostLiteOptionQuery query) {
        CostLiteBusinessDictionaryClient client = clients.getIfAvailable();
        if (client == null) throw new ServiceException("业务字典尚未接入，请联系开发人员");
        String type = query.getOptionSourceCode() == null ? "" : query.getOptionSourceCode().trim();
        if (type.isEmpty()) throw new ServiceException("请填写字典类型编码");
        List<CostLiteBusinessDictionaryClient.Item> source = client.findByType(type);
        if (source == null) throw new ServiceException("业务字典接口未返回结果：" + type);
        String keyword = query.getKeyword() == null ? "" : query.getKeyword().trim().toLowerCase(Locale.ROOT);
        List<CostLiteOption> filtered = new ArrayList<>();
        for (CostLiteBusinessDictionaryClient.Item item : source) {
            if (item == null || !hasText(item.getCode()) || !hasText(item.getLabel())) {
                throw new ServiceException("业务字典项必须提供编码和名称：" + type);
            }
            if (!keyword.isEmpty() && !item.getCode().toLowerCase(Locale.ROOT).contains(keyword)
                    && !item.getLabel().toLowerCase(Locale.ROOT).contains(keyword)) continue;
            CostLiteOption option = new CostLiteOption(item.getCode(), item.getLabel());
            option.setDisabled(item.isDisabled());
            filtered.add(option);
        }
        int pageNum = Math.max(1, query.getPageNum());
        int pageSize = Math.min(200, Math.max(1, query.getPageSize()));
        int total = filtered.size();
        int from = (int) Math.min((long) (pageNum - 1) * pageSize, total);
        int to = Math.min(from + pageSize, total);
        CostLiteOptionPage page = new CostLiteOptionPage(new ArrayList<>(filtered.subList(from, to)), total, to < total);
        page.setHasOptionSnapshot(keyword.isEmpty() && pageNum == 1 && to == total && total > 0 && total <= MATRIX_OPTION_LIMIT);
        return page;
    }

    private boolean hasText(String value) { return value != null && !value.trim().isEmpty(); }
}
