package ru.portfolio.sa.integration;

import com.sun.net.httpserver.HttpServer;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.web.client.RestClient;
import ru.portfolio.sa.dto.ApplicationModels.*;
import static org.assertj.core.api.Assertions.assertThat;

/** Exercises the production HTTP factory and converters against loopback, never Integra. */
@ExtendWith(OutputCaptureExtension.class)
class ApplicationTransportTest {
    record Received(String method, String path, String contentType, String length, String transfer, byte[] body) {}

    @ParameterizedTest
    @CsvSource({"POST,false,false", "POST,true,false", "APPROVED,false,false", "APPROVED,true,false",
            "REJECTED,false,false", "REJECTED,true,false", "PROCESSED,false,false", "PROCESSED,true,false",
            "APPROVED,false,true", "APPROVED,true,true"})
    void productionClientSendsMultipart(String action, boolean withFile, boolean diagnostics, CapturedOutput output) throws Exception {
        var received = new ArrayBlockingQueue<Received>(1);
        var server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/", exchange -> {
            var headers = exchange.getRequestHeaders();
            received.add(new Received(exchange.getRequestMethod(), exchange.getRequestURI().toString(),
                    headers.getFirst("Content-Type"), headers.getFirst("Content-Length"),
                    headers.getFirst("Transfer-Encoding"), exchange.getRequestBody().readAllBytes()));
            exchange.getResponseHeaders().set("Content-Type", "application/json");
            byte[] response = "{\"applicationId\":\"APP-private\"}".getBytes(StandardCharsets.UTF_8);
            exchange.sendResponseHeaders(200, response.length);
            exchange.getResponseBody().write(response);
            exchange.close();
        });
        server.start();
        try {
            String base = "http://127.0.0.1:" + server.getAddress().getPort();
            var client = new IntegraConfiguration().integraHttpClient(RestClient.builder());
            var service = new IntegraService(client, base + "///", base, "/unused", "/unused", "/unused");
            ReflectionTestUtils.setField(service, "diagnosticsEnabled", diagnostics);
            byte[] binary = {0, 1, 13, 10, (byte) 255, (byte) 128, 42};
            var file = withFile ? new MockMultipartFile("file", "private.pdf", "application/pdf", binary) : null;
            Application result;
            if (action.equals("POST")) {
                result = service.createApplication(new CreateApplication("CL-private", "account-private", "subject-private", "text-private"), file);
            } else {
                result = service.updateApplication(new UpdateApplication("APP-private", "EMP-private", action,
                        action.equals("REJECTED") ? "reason-private" : null,
                        action.equals("PROCESSED") ? "result-private" : null), file);
            }
            assertThat(result.applicationId()).isEqualTo("APP-private");
            Received request = received.poll(5, TimeUnit.SECONDS);
            assertThat(request).isNotNull();
            assertThat(request.method()).isEqualTo(action.equals("POST") ? "POST" : "PUT");
            assertThat(request.path()).isEqualTo("/rest/crm-client/task");
            var type = org.springframework.http.MediaType.parseMediaType(request.contentType());
            assertThat(type.isCompatibleWith(org.springframework.http.MediaType.MULTIPART_FORM_DATA)).isTrue();
            String boundary = type.getParameter("boundary");
            assertThat(boundary).isNotBlank();
            String body = new String(request.body(), StandardCharsets.ISO_8859_1);
            assertThat(body).startsWith("--" + boundary + "\r\n").endsWith("--" + boundary + "--\r\n");
            assertThat(body).doesNotContain("name=\"data\"", "application/json");
            if (request.length() != null) assertThat(Long.parseLong(request.length())).isEqualTo(request.body().length);
            else assertThat(request.transfer()).isEqualToIgnoringCase("chunked");
            if (withFile) assertThat(body).contains("name=\"file\"; filename=\"private.pdf\"", "Content-Type: application/pdf",
                    new String(binary, StandardCharsets.ISO_8859_1));
            else assertThat(body).doesNotContain("name=\"file\"", "filename=");
            if (diagnostics) {
                assertThat(output.getOut()).contains("method=PUT", "url=" + base + "/rest/crm-client/task",
                        "contentType=multipart/form-data;boundary=", "fields=[applicationId, employeeId, status",
                        "filePresent=" + withFile, "fileSize=" + (withFile ? binary.length : 0), "status=200");
            } else assertThat(output.getOut()).doesNotContain("Integra application request", "Integra application response");
            assertThat(output.getOut()).doesNotContain("APP-private", "EMP-private", "private.pdf", "reason-private", "result-private");
        } finally {
            server.stop(0);
        }
    }
}
