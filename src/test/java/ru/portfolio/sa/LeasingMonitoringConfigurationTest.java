package ru.portfolio.sa;

import org.junit.jupiter.api.Test;
import org.springframework.boot.env.YamlPropertySourceLoader;
import org.springframework.core.io.ClassPathResource;
import org.springframework.mock.env.MockEnvironment;
import static org.assertj.core.api.Assertions.assertThat;

class LeasingMonitoringConfigurationTest {
    private MockEnvironment config() throws Exception {
        var env = new MockEnvironment();
        new YamlPropertySourceLoader().load("application", new ClassPathResource("application.yml"))
                .forEach(source -> env.getPropertySources().addLast(source));
        return env;
    }
    @Test void bothEndpointsDefaultToPreprod() throws Exception {
        var env = config();
        assertThat(env.getProperty("leasing-monitoring.api-url")).isEqualTo("https://integra-preprod.7tech.cloud/rest/leasing-monitoring");
        assertThat(env.getProperty("leasing-monitoring.clients-url")).isEqualTo("https://integra-preprod.7tech.cloud/rest/leasing-clients/search");
    }
    @Test void existingBaseUrlOverrideAppliesToBoth() throws Exception {
        var env = config().withProperty("INTEGRA_BASE_URL", "https://integration.test");
        assertThat(env.getProperty("leasing-monitoring.api-url")).isEqualTo("https://integration.test/rest/leasing-monitoring");
        assertThat(env.getProperty("leasing-monitoring.clients-url")).isEqualTo("https://integration.test/rest/leasing-clients/search");
    }
    @Test void endpointOverridesKeepExistingEnvironmentNames() throws Exception {
        var env = config().withProperty("LEASING_MONITORING_API_URL", "https://monitor.test/api")
                .withProperty("LEASING_MONITORING_CLIENTS_URL", "https://search.test/api");
        assertThat(env.getProperty("leasing-monitoring.api-url")).isEqualTo("https://monitor.test/api");
        assertThat(env.getProperty("leasing-monitoring.clients-url")).isEqualTo("https://search.test/api");
    }
}
