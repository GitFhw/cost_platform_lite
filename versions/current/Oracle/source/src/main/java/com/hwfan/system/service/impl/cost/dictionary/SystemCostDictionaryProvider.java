package com.hwfan.system.service.impl.cost.dictionary;

import com.hwfan.common.core.domain.entity.CostDictData;
import com.hwfan.system.mapper.CostDictDataMapper;
import com.hwfan.system.mapper.CostDictTypeMapper;
import com.hwfan.system.service.cost.dictionary.CostDictionaryProvider;

import java.util.List;

/**
 * 标准系统字典表适配器。
 */
public class SystemCostDictionaryProvider implements CostDictionaryProvider {
    private final CostDictDataMapper dictDataMapper;
    private final CostDictTypeMapper dictTypeMapper;

    public SystemCostDictionaryProvider(CostDictDataMapper dictDataMapper, CostDictTypeMapper dictTypeMapper) {
        this.dictDataMapper = dictDataMapper;
        this.dictTypeMapper = dictTypeMapper;
    }

    @Override
    public boolean containsType(String dictType) {
        return dictTypeMapper.selectDictTypeByType(dictType) != null;
    }

    @Override
    public boolean containsValue(String dictType, String dictValue) {
        List<CostDictData> values = dictDataMapper.selectDictDataByType(dictType);
        return values.stream()
                .anyMatch(item -> dictValue.equals(item.getDictValue()) && "0".equals(item.getStatus()));
    }
}
