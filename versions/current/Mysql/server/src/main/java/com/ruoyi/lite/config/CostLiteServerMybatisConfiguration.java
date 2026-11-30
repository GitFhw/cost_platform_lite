package com.ruoyi.lite.config;

import com.baomidou.mybatisplus.extension.spring.MybatisSqlSessionFactoryBean;
import com.zaxxer.hikari.HikariDataSource;
import javax.sql.DataSource;
import org.apache.ibatis.session.SqlSessionFactory;
import org.mybatis.spring.SqlSessionTemplate;
import org.mybatis.spring.annotation.MapperScan;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.context.ApplicationContext;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.env.Environment;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

/** MyBatis wiring for the standalone preview server; embedded hosts supply their own. */
@Configuration
@MapperScan(basePackages = "com.ruoyi.system.mapper", sqlSessionFactoryRef = "sqlSessionFactory")
public class CostLiteServerMybatisConfiguration {
    @Bean
    public com.fasterxml.jackson.databind.ObjectMapper costLiteJsonObjectMapper() {
        return new com.fasterxml.jackson.databind.ObjectMapper();
    }

    @Bean(name = "costLiteDataSource", destroyMethod = "close")
    public HikariDataSource costLiteDataSource(Environment environment) {
        HikariDataSource dataSource = new HikariDataSource();
        dataSource.setDriverClassName(environment.getRequiredProperty("spring.datasource.driver-class-name"));
        dataSource.setJdbcUrl(environment.getRequiredProperty("spring.datasource.url"));
        dataSource.setUsername(environment.getRequiredProperty("spring.datasource.username"));
        dataSource.setPassword(environment.getRequiredProperty("spring.datasource.password"));
        dataSource.setPoolName("cost-lite-pool");
        return dataSource;
    }

    @Bean(name = "costLiteTransactionManager")
    public PlatformTransactionManager costLiteTransactionManager(
            @org.springframework.beans.factory.annotation.Qualifier("costLiteDataSource") DataSource dataSource) {
        return new DataSourceTransactionManager(dataSource);
    }

    @Bean
    public SqlSessionFactory sqlSessionFactory(
            @org.springframework.beans.factory.annotation.Qualifier("costLiteDataSource") DataSource dataSource,
            ApplicationContext applicationContext) throws Exception {
        MybatisSqlSessionFactoryBean factory = new MybatisSqlSessionFactoryBean();
        factory.setDataSource(dataSource);
        factory.setMapperLocations(applicationContext.getResources("classpath*:cost-lite/mapper/**/*Mapper.xml"));
        factory.setTypeAliasesPackage("com.ruoyi.system.domain,com.ruoyi.common.core.domain");
        com.baomidou.mybatisplus.core.MybatisConfiguration configuration = new com.baomidou.mybatisplus.core.MybatisConfiguration();
        configuration.setMapUnderscoreToCamelCase(true);
        factory.setConfiguration(configuration);
        return factory.getObject();
    }

    @Bean
    public SqlSessionTemplate sqlSessionTemplate(SqlSessionFactory sqlSessionFactory) {
        return new SqlSessionTemplate(sqlSessionFactory);
    }

    @Bean(name = "costLiteTransactionTemplate")
    public TransactionTemplate costLiteTransactionTemplate(
            @Qualifier("costLiteTransactionManager") PlatformTransactionManager transactionManager) {
        return new TransactionTemplate(transactionManager);
    }
}
