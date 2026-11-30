package com.ruoyi.lite.demo;

import com.costplatform.lite.extension.CostLiteBusinessDictionaryClient;
import com.costplatform.lite.extension.CostLiteMasterDataClient;
import com.ruoyi.common.exception.ServiceException;
import org.springframework.boot.autoconfigure.condition.ConditionalOnMissingBean;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Profile;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Locale;

/** 本机页面演示数据；仅显式启用 local-demo 时生效。 */
@Configuration(proxyBeanMethods = false)
@Profile("local-demo")
public class CostLiteDemoOptionsConfiguration {
    @Bean
    @ConditionalOnMissingBean(CostLiteBusinessDictionaryClient.class)
    public CostLiteBusinessDictionaryClient demoBusinessDictionaryClient() {
        return type -> {
            if (!"audit_node".equalsIgnoreCase(type) && !"cable_type".equalsIgnoreCase(type)) {
                throw new ServiceException("本地演示字典不存在：" + type);
            }
            return Arrays.asList(new CostLiteBusinessDictionaryClient.Item("MOOR", "系缆（演示）"),
                    new CostLiteBusinessDictionaryClient.Item("UNMOOR", "解缆（演示）"));
        };
    }

    @Bean
    @ConditionalOnMissingBean(CostLiteMasterDataClient.class)
    public CostLiteMasterDataClient demoMasterDataClient() {
        return new CostLiteMasterDataClient() {
            @Override public List<Item> listCatalogs() {
                return Arrays.asList(new Item("cargo", "货种（演示）"), new Item("country", "国家地区（演示）"));
            }
            @Override public Page search(String catalogCode, String keyword, int pageNum, int pageSize) {
                List<Item> all;
                if ("cargo".equals(catalogCode)) {
                    all = Arrays.asList(new Item("DEMO_COAL_POWER", "动力煤（演示）"),
                            new Item("DEMO_COAL_COKE", "焦煤（演示）"),
                            new Item("DEMO_COAL_AN", "无烟煤（演示）"));
                } else if ("country".equals(catalogCode)) {
                    all = Arrays.asList(new Item("DEMO_CN", "中国（演示）"),
                            new Item("DEMO_AU", "澳大利亚（演示）"),
                            new Item("DEMO_ID", "印度尼西亚（演示）"));
                } else throw new ServiceException("本地主数据演示目录不存在：" + catalogCode);
                String key = keyword == null ? "" : keyword.trim().toLowerCase(Locale.ROOT);
                List<Item> filtered = new ArrayList<>();
                for (Item item : all) {
                    if (key.isEmpty() || item.getCode().toLowerCase(Locale.ROOT).contains(key)
                            || item.getLabel().toLowerCase(Locale.ROOT).contains(key)) filtered.add(item);
                }
                int size = Math.max(1, Math.min(200, pageSize));
                int num = Math.max(1, pageNum);
                int from = (int) Math.min((long) (num - 1) * size, filtered.size());
                int to = Math.min(from + size, filtered.size());
                Page page = new Page();
                page.setRows(new ArrayList<>(filtered.subList(from, to)));
                page.setTotal((long) filtered.size());
                page.setHasMore(to < filtered.size());
                return page;
            }
        };
    }
}
