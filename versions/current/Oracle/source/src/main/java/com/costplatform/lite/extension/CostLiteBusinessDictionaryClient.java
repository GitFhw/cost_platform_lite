package com.costplatform.lite.extension;

import java.util.List;

/** 项目实现一次：按字典类型从业务字典服务查询选项。 */
public interface CostLiteBusinessDictionaryClient {
    List<Item> findByType(String dictType);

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
}
