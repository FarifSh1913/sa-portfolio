package ru.portfolio.sa.integration;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.atomic.AtomicReference;
import static org.assertj.core.api.Assertions.*;

@ExtendWith(OutputCaptureExtension.class)
class LeasingMonitoringTransportTest {
    @Test void productionHttpClientPreservesUtf8AndRequestContract(CapturedOutput output) throws Exception {
        var server = HttpServer.create(new InetSocketAddress("127.0.0.1",0),0);
        var rawQuery = new AtomicReference<String>();
        var payload = new AtomicReference<String>();
        var method = new AtomicReference<String>();
        var accept = new AtomicReference<String>();
        var type = new AtomicReference<String>();
        server.createContext("/rest/leasing-clients/search", exchange -> {
            rawQuery.set(exchange.getRequestURI().getRawQuery());
            accept.set(exchange.getRequestHeaders().getFirst("Accept"));
            var bytes = "[{\"clientId\":\"TEST-CLIENT\",\"companyName\":\"Тех & Тест +\"}]".getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().set("Content-Type","application/json; charset=UTF-8");
            exchange.sendResponseHeaders(200,bytes.length);
            exchange.getResponseBody().write(bytes); exchange.close();
        });
        server.createContext("/rest/leasing-monitoring", exchange -> {
            method.set(exchange.getRequestMethod());
            type.set(exchange.getRequestHeaders().getFirst("Content-Type"));
            payload.set(new String(exchange.getRequestBody().readAllBytes(),StandardCharsets.UTF_8));
            var bytes = "{\"client\":{\"clientId\":\"TEST-CLIENT\",\"companyName\":\"Тест\"}}".getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().set("Content-Type","application/json");
            exchange.sendResponseHeaders(200,bytes.length);
            exchange.getResponseBody().write(bytes); exchange.close();
        });
        server.start();
        try {
            String base = "http://127.0.0.1:" + server.getAddress().getPort();
            var http = new IntegraConfiguration().integraHttpClient(RestClient.builder());
            var service = new IntegraService(http,base,base + "/evening","/account","/crm","/finance");
            assertThat(service.leasingClients("тех & тест +").getFirst().name()).isEqualTo("Тех & Тест +");
            assertThat(rawQuery.get()).isEqualTo("q=%D1%82%D0%B5%D1%85%20%26%20%D1%82%D0%B5%D1%81%D1%82%20%2B");
            assertThat(accept.get()).isEqualTo("application/json");
            var response = service.leasingMonitoring("TEST-CLIENT");
            var json = new ObjectMapper().readTree(payload.get());
            assertThat(method.get()).isEqualTo("POST");
            assertThat(type.get()).startsWith("application/json");
            assertThat(json.get("clientId").asText()).isEqualTo("TEST-CLIENT");
            assertThat(json.get("requestId").asText()).isEqualTo(response.requestId().toString());
            assertThat(json.size()).isEqualTo(2);
            assertThat(json.has("messageTypes")).isFalse();
            assertThat(output.getOut()).contains("source=integra", "operation=client-search", "operation=monitoring", "upstreamStatus=200", "durationMs=", "startedAt=")
                    .doesNotContain("Тех & Тест", "q=%D1");
        } finally { server.stop(0); }
    }
    @Test void diagnosticsIdentifyExternal404WithoutLeakingCredentials(CapturedOutput output) throws Exception {
        var server = HttpServer.create(new InetSocketAddress("127.0.0.1",0),0);
        server.createContext("/rest/leasing-clients/search", exchange -> {
            byte[] bytes = "{\"message\":\"private-token-from-body\"}".getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().set("Content-Type","application/json");
            exchange.sendResponseHeaders(404,bytes.length); exchange.getResponseBody().write(bytes); exchange.close();
        });
        server.start();
        try {
            String base = "http://127.0.0.1:" + server.getAddress().getPort();
            var service = new IntegraService(new IntegraConfiguration().integraHttpClient(RestClient.builder()),base,base,"/account","/crm","/finance");
            org.springframework.test.util.ReflectionTestUtils.setField(service,"leasingClientsUrl",base + "/rest/leasing-clients/search?token=private-query-token");
            assertThatThrownBy(() -> service.leasingClients("private-search-text")).isInstanceOf(RestClientResponseException.class);
            assertThat(output.getOut()).contains("source=integra", "upstreamStatus=404", "outcome=error", "endpoint=" + base + "/rest/leasing-clients/search")
                    .doesNotContain("private-token-from-body","private-query-token","private-search-text");
        } finally { server.stop(0); }
    }
}
