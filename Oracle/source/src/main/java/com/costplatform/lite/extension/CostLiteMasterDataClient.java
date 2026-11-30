package com.costplatform.lite.extension;

import java.util.ArrayList;
import java.util.List;

/** 项目接入方实现此接口，从自定义 Controller 获取业务主数据。 */
public interface CostLiteMasterDataClient {
    /** 返回接入方提供的主数据目录；code 在本接口中必须唯一。 */
    List<Item> listCatalogs();

    /** 按目录、关键字和页码检索；业务编码保持来源系统原值。 */
    Page search(String catalogCode, String keyword, int pageNum, int pageSize);

    /** 目录和业务选项均使用统一的 code、label 字段。 */
    class Item {
        private String code;
        private String label;
        private boolean disabled;

        public Item() { }
        public Item(String code, String label) { this.code = code; this.label = label; }
        public String getCode() { return code; }
        public void setCode(String code) { this.code = code; }
        public String getLabel() { return label; }
        public void setLabel(String label) { this.label = label; }
        public boolean isDisabled() { return disabled; }
        public void setDisabled(boolean disabled) { this.disabled = disabled; }
    }

    class Page {
        private List<Item> rows = new ArrayList<>();
        private Long total;
        private Boolean hasMore;
        public List<Item> getRows() { return rows; }
        public void setRows(List<Item> rows) { this.rows = rows == null ? new ArrayList<>() : rows; }
        public Long getTotal() { return total; }
        public void setTotal(Long total) { this.total = total; }
        public Boolean getHasMore() { return hasMore; }
        public void setHasMore(Boolean hasMore) { this.hasMore = hasMore; }
    }
}
