package example.integration.masterdata;

import com.costplatform.lite.extension.CostLiteBusinessDictionaryClient;
import org.springframework.stereotype.Component;
import java.util.ArrayList;
import java.util.List;

/** 实现一次：调用项目已有的统一认证字典服务。 */
@Component
public class BusinessDictionaryAdapter implements CostLiteBusinessDictionaryClient {
    private final BusinessDictionaryService service;
    public BusinessDictionaryAdapter(BusinessDictionaryService service) { this.service = service; }
    @Override public List<Item> findByType(String dictType) {
        List<BusinessDictionaryItem> source = service.findByType(dictType);
        if (source == null) throw new IllegalStateException("业务字典服务返回空结果：" + dictType);
        List<Item> result = new ArrayList<>();
        for (BusinessDictionaryItem row : source) {
            Item item = new Item(row.getDictValue(), row.getDictLabel());
            item.setDisabled(!"0".equals(row.getStatus()));
            result.add(item);
        }
        return result;
    }

    /** 项目实现此接口，在这里对接自己的 Feign 或 Java 服务并处理鉴权。 */
    public interface BusinessDictionaryService { List<BusinessDictionaryItem> findByType(String dictType); }
    public interface BusinessDictionaryItem { String getDictValue(); String getDictLabel(); String getStatus(); }
}
