package ru.portfolio.sa;

import org.junit.jupiter.api.Test;
import org.springframework.boot.env.YamlPropertySourceLoader;
import org.springframework.core.io.ClassPathResource;
import org.springframework.mock.env.MockEnvironment;
import org.springframework.ui.ExtendedModelMap;
import ru.portfolio.sa.controller.PortfolioController;
import ru.portfolio.sa.orders.OrderStore;
import static org.assertj.core.api.Assertions.assertThat;

class OrdersConfigurationTest {
    @Test void urlDefaultsAndOverrides() throws Exception {
        var env = new MockEnvironment();
        new YamlPropertySourceLoader().load("application", new ClassPathResource("application.yml"))
            .forEach(source -> env.getPropertySources().addLast(source));
        assertThat(env.getProperty("metallurgy.orders-url")).isEqualTo("https://integra-preprod.7tech.cloud/rest/production/orders");
        env.withProperty("INTEGRA_BASE_URL","https://integration.test");
        assertThat(env.getProperty("metallurgy.orders-url")).isEqualTo("https://integration.test/rest/production/orders");
        env.withProperty("METALLURGY_ORDERS_URL","https://override.test/orders");
        assertThat(env.getProperty("metallurgy.orders-url")).isEqualTo("https://override.test/orders");
    }
    @Test void menuOrderAndStoreIsNotAComponent() {
        var model=new ExtendedModelMap();
        assertThat(new PortfolioController().metallurgy(model)).isEqualTo("metallurgy");
        var sections=(java.util.Map<?,?>)model.get("sections");
        assertThat(sections.keySet().stream().map(Object::toString).toList()).containsExactly(
            "architecture","artifacts","ai-agent","evening-plans","energo","energo-applications","antistress","leasing-monitoring","catalog-pricing","metallurgy");
        assertThat(org.springframework.core.annotation.AnnotationUtils.findAnnotation(OrderStore.class,org.springframework.stereotype.Component.class)).isNull();
    }
}
