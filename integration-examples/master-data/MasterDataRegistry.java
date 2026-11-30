package example.integration.masterdata;

import com.costplatform.lite.extension.CostLiteMasterDataClient.Item;
import com.costplatform.lite.extension.CostLiteMasterDataClient.Page;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.stereotype.Component;
import org.springframework.web.bind.annotation.RequestMethod;
import org.springframework.web.method.HandlerMethod;
import org.springframework.web.servlet.mvc.method.RequestMappingInfo;
import org.springframework.web.servlet.mvc.method.annotation.RequestMappingHandlerMapping;

import java.lang.reflect.InvocationTargetException;
import java.lang.reflect.Method;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** 从 Spring MVC 已注册的方法中发现允许计费使用的主数据接口。 */
@Component
public class MasterDataRegistry {
    private final ObjectProvider<RequestMappingHandlerMapping> mappings;

    public MasterDataRegistry(@Qualifier("requestMappingHandlerMapping")
                              ObjectProvider<RequestMappingHandlerMapping> mappings) {
        this.mappings = mappings;
    }

    public List<Item> catalogs() {
        List<Item> result = new ArrayList<>();
        for (Map.Entry<String, HandlerMethod> entry : registered().entrySet()) {
            MasterDataOption option = entry.getValue().getMethodAnnotation(MasterDataOption.class);
            result.add(new Item(entry.getKey(), option.name()));
        }
        result.sort(Comparator.comparing(Item::getCode));
        return result;
    }

    public Page search(String code, String keyword, int pageNum, int pageSize) {
        if (pageNum < 1 || pageSize < 1 || pageSize > 200) throw new IllegalArgumentException("分页参数无效");
        HandlerMethod handler = registered().get(code);
        if (handler == null) throw new IllegalArgumentException("不支持的主数据目录：" + code);
        HandlerMethod resolved = handler.createWithResolvedBean();
        try {
            return (Page) resolved.getMethod().invoke(resolved.getBean(), keyword == null ? "" : keyword, pageNum, pageSize);
        } catch (IllegalAccessException ex) {
            throw new IllegalStateException("无法调用主数据方法：" + code, ex);
        } catch (InvocationTargetException ex) {
            Throwable cause = ex.getCause();
            if (cause instanceof RuntimeException) throw (RuntimeException) cause;
            throw new IllegalStateException("主数据查询失败：" + code, cause);
        }
    }

    private Map<String, HandlerMethod> registered() {
        RequestMappingHandlerMapping mapping = mappings.getIfAvailable();
        if (mapping == null) throw new IllegalStateException("未找到 Spring MVC 接口映射");
        Map<String, HandlerMethod> result = new LinkedHashMap<>();
        for (Map.Entry<RequestMappingInfo, HandlerMethod> entry : mapping.getHandlerMethods().entrySet()) {
            HandlerMethod handler = entry.getValue();
            if (!MasterDataController.class.isAssignableFrom(handler.getBeanType())) continue;
            MasterDataOption option = handler.getMethodAnnotation(MasterDataOption.class);
            if (option == null) continue;
            Method method = handler.getMethod();
            Class<?>[] parameters = method.getParameterTypes();
            if (!option.code().matches("[A-Za-z0-9_-]{1,64}") || option.name().trim().isEmpty()) {
                throw new IllegalStateException("主数据接口的编码或名称无效：" + method.getName());
            }
            if (!entry.getKey().getMethodsCondition().getMethods().contains(RequestMethod.GET)
                    || parameters.length != 3 || parameters[0] != String.class
                    || parameters[1] != int.class || parameters[2] != int.class || method.getReturnType() != Page.class) {
                throw new IllegalStateException("主数据方法必须为 GET，并接收 String、int、int，返回 Page：" + method.getName());
            }
            if (result.put(option.code(), handler) != null) {
                throw new IllegalStateException("主数据目录编码重复：" + option.code());
            }
        }
        return result;
    }
}
