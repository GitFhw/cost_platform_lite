package com.ruoyi.system.service.impl.cost;

import com.ruoyi.common.exception.ServiceException;
import com.ruoyi.system.domain.cost.CostScene;
import com.ruoyi.system.domain.cost.CostVariable;
import com.ruoyi.system.mapper.cost.CostSceneMapper;
import com.ruoyi.system.mapper.cost.CostVariableMapper;
import com.ruoyi.system.service.cost.dictionary.CostDictionaryProvider;
import com.ruoyi.system.service.cost.variable.*;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.NullAndEmptySource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.Arrays;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class CostVariableJsonConfigTest {
    private CostVariableServiceImpl service;
    private CostVariableMapper mapper;

    @BeforeEach
    void setUp() {
        service = new CostVariableServiceImpl();
        mapper = mock(CostVariableMapper.class);
        CostSceneMapper scenes = mock(CostSceneMapper.class);
        CostScene scene = new CostScene();
        scene.setSceneId(10L);
        scene.setStatus("0");
        when(scenes.selectById(10L)).thenReturn(scene);
        CostDictionaryProvider dictionaries = mock(CostDictionaryProvider.class);
        when(dictionaries.containsType(anyString())).thenReturn(true);
        when(dictionaries.containsValue(anyString(), anyString())).thenReturn(true);
        when(mapper.insert(any(CostVariable.class))).thenReturn(1);
        when(mapper.updateById(any(CostVariable.class))).thenReturn(1);
        ReflectionTestUtils.setField(service, "variableMapper", mapper);
        ReflectionTestUtils.setField(service, "sceneMapper", scenes);
        ReflectionTestUtils.setField(service, "dictionaryProvider", dictionaries);
        ReflectionTestUtils.setField(service, "variableSourceHandlerChain", new VariableSourceHandlerChain(Arrays.asList(
                new DictVariableSourceHandler(), new RemoteVariableSourceHandler(), new InputVariableSourceHandler())));
    }

    @ParameterizedTest
    @NullAndEmptySource
    @ValueSource(strings = {" ", "\t\n"})
    void omittedOrBlankOptionJsonIsSqlNullBeforeInsertAndUpdate(String json) {
        CostVariable variable = cargo();
        variable.setOptionConfigJson(json);
        assertEquals(1, service.insertVariable(variable));
        assertNull(variable.getOptionConfigJson());
        variable.setVariableId(1L);
        variable.setOptionConfigJson(json);
        assertEquals(1, service.updateVariable(variable));
        assertNull(variable.getOptionConfigJson());
    }

    @Test
    void validOptionObjectIsRetainedForPersistence() {
        CostVariable variable = cargo();
        variable.setOptionConfigJson("  {\"filter\":{\"enabled\":true}} \n");
        service.insertVariable(variable);
        assertEquals("{\"filter\":{\"enabled\":true}}", variable.getOptionConfigJson());
    }

    @ParameterizedTest
    @ValueSource(strings = {"not-json", "{", "[]", "{\"a\":1} trailing", "{} {}"})
    void invalidOptionJsonIsRejectedBeforeMapperWrite(String json) {
        CostVariable variable = cargo();
        variable.setOptionConfigJson(json);
        assertThrows(ServiceException.class, () -> service.insertVariable(variable));
        verify(mapper, never()).insert(any(CostVariable.class));
    }

    @Test
    void allRemoteJsonFieldsNormalizeBlankDocumentsBeforeInsert() {
        CostVariable variable = remote();
        variable.setQueryConfigJson("");
        variable.setRequestHeadersJson(" ");
        variable.setBodyTemplateJson("\n");
        variable.setAuthConfigJson("\t");
        variable.setResponseConfigJson("");
        variable.setMappingConfigJson("");
        variable.setPageConfigJson(" ");
        variable.setAdapterConfigJson("");
        service.insertVariable(variable);
        assertNull(variable.getQueryConfigJson());
        assertNull(variable.getRequestHeadersJson());
        assertNull(variable.getBodyTemplateJson());
        assertNull(variable.getAuthConfigJson());
        assertNull(variable.getResponseConfigJson());
        assertNull(variable.getMappingConfigJson());
        assertNull(variable.getPageConfigJson());
        assertNull(variable.getAdapterConfigJson());
    }

    @Test
    void validRemoteJsonPayloadKeepsItsArrayAndObjectShapes() {
        CostVariable variable = remote();
        variable.setBodyTemplateJson(" [1,2] ");
        variable.setQueryConfigJson(" {\"enabled\":true} ");
        service.insertVariable(variable);
        assertEquals("[1,2]", variable.getBodyTemplateJson());
        assertEquals("{\"enabled\":true}", variable.getQueryConfigJson());
    }

    @Test
    void malformedRemoteJsonCannotReachDatabase() {
        CostVariable variable = remote();
        variable.setBodyTemplateJson("{} garbage");
        assertThrows(ServiceException.class, () -> service.insertVariable(variable));
        verify(mapper, never()).insert(any(CostVariable.class));
    }

    private CostVariable cargo() {
        CostVariable variable = new CostVariable();
        variable.setSceneId(10L);
        variable.setVariableCode("cargo");
        variable.setVariableName("货类");
        variable.setVariableType("DICT");
        variable.setDataType("STRING");
        variable.setSourceType("DICT");
        variable.setOptionSourceType("PLATFORM_DICT");
        variable.setDictType("cargo_type");
        variable.setStatus("0");
        return variable;
    }

    private CostVariable remote() {
        CostVariable variable = cargo();
        variable.setVariableCode("remote_value");
        variable.setVariableType("NUMBER");
        variable.setDataType("NUMBER");
        variable.setSourceType("REMOTE");
        variable.setOptionSourceType("NONE");
        variable.setSourceSystem("test");
        variable.setRemoteApi("http://example.invalid/value");
        variable.setAuthType("NONE");
        return variable;
    }
}
