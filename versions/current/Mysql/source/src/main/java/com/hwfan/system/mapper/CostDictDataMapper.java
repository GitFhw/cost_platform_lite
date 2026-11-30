package com.hwfan.system.mapper;

import com.hwfan.common.core.domain.entity.CostDictData;
import org.apache.ibatis.annotations.Param;

import java.util.List;

/**
 * 字典表 数据层
 *
 * @author ruoyi
 */
public interface CostDictDataMapper {
    /**
     * 根据条件分页查询字典数据
     *
     * @param dictData 字典数据信息
     *
     * @return 字典数据集合信息
     */
    public List<CostDictData> selectDictDataList(CostDictData dictData);

    /**
     * 根据字典类型查询字典数据
     *
     * @param dictType 字典类型
     *
     * @return 字典数据集合信息
     */
    public List<CostDictData> selectDictDataByType(String dictType);

    /**
     * 根据字典类型查询全部状态的字典数据。
     *
     * <p>仅用于规则编辑器历史值回显；新增规则的合法性校验仍使用
     * {@link #selectDictDataByType(String)}，避免停用字典值重新进入业务。</p>
     *
     * @param dictType 字典类型
     * @return 字典数据集合信息
     */
    public List<CostDictData> selectAllDictDataByType(String dictType);

    /**
     * 根据字典类型和字典键值查询字典数据信息
     *
     * @param dictType  字典类型
     * @param dictValue 字典键值
     *
     * @return 字典标签
     */
    public String selectDictLabel(@Param("dictType") String dictType, @Param("dictValue") String dictValue);

    /**
     * 根据字典数据ID查询信息
     *
     * @param dictCode 字典数据ID
     *
     * @return 字典数据
     */
    public CostDictData selectDictDataById(Long dictCode);

    /**
     * 查询字典数据
     *
     * @param dictType 字典类型
     *
     * @return 字典数据
     */
    public int countDictDataByType(String dictType);

    /**
     * 通过字典ID删除字典数据信息
     *
     * @param dictCode 字典数据ID
     *
     * @return 结果
     */
    public int deleteDictDataById(Long dictCode);

    /**
     * 批量删除字典数据信息
     *
     * @param dictCodes 需要删除的字典数据ID
     *
     * @return 结果
     */
    public int deleteDictDataByIds(Long[] dictCodes);

    /**
     * 新增字典数据信息
     *
     * @param dictData 字典数据信息
     *
     * @return 结果
     */
    public int insertDictData(CostDictData dictData);

    /**
     * 修改字典数据信息
     *
     * @param dictData 字典数据信息
     *
     * @return 结果
     */
    public int updateDictData(CostDictData dictData);

    /**
     * 同步修改字典类型
     *
     * @param oldDictType 旧字典类型
     * @param newDictType 新旧字典类型
     *
     * @return 结果
     */
    public int updateDictDataType(@Param("oldDictType") String oldDictType, @Param("newDictType") String newDictType);
}
