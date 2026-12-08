package ru.portfolio.sa.presentation;

import com.sun.net.httpserver.HttpServer;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.http.MediaType;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.web.client.RestClient;
import ru.portfolio.sa.integration.IntegraService;
import ru.portfolio.sa.dto.ApplicationModels.CreateApplication;
import static org.assertj.core.api.Assertions.assertThat;

/** Actual HTTP serialization to loopback only. No calls or records in Integra. */
class PresentationTransportTest {
    record Received(String method, String path, String type, String transfer, byte[] body) {
        String text() { return new String(body, StandardCharsets.UTF_8); }
        byte[] filePart() {
            String boundary = MediaType.parseMediaType(type).getParameter("boundary");
            String wire = new String(body, StandardCharsets.ISO_8859_1);
            int start = wire.indexOf("Content-Disposition: form-data; name=\"file\"");
            int end = wire.indexOf("\r\n--" + boundary, start);
            return java.util.Arrays.copyOfRange(body, start, end);
        }
    }

    @ParameterizedTest
    @CsvSource({"mp4,video/mp4,64", "mp4,video/mp4,11534337", "webm,video/webm,64",
            "gif,image/gif,64", "png,image/png,64", "png,image/png,6291457",
            "jpg,image/jpeg,64", "webp,image/webp,64"})
    void sameFilePartAsEnergoForEveryUpload(String extension, String mime, int size) throws Exception {
        var requests = new ArrayBlockingQueue<Received>(4);
        var server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/", exchange -> {
            var headers = exchange.getRequestHeaders();
            requests.add(new Received(exchange.getRequestMethod(), exchange.getRequestURI().getPath(),
                    headers.getFirst("Content-Type"), headers.getFirst("Transfer-Encoding"),
                    exchange.getRequestBody().readAllBytes()));
            String path = exchange.getRequestURI().getPath();
            String json = path.endsWith("task") ? "{\"applicationId\":\"test\"}" : path.endsWith("media")
                    ? "{\"mediaKey\":\"slide.advantages\",\"fileId\":\"test\"}" : PresentationProxyTest.PROJECT;
            byte[] response = json.getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().set("Content-Type", "application/json");
            exchange.sendResponseHeaders(200, response.length);
            exchange.getResponseBody().write(response);
            exchange.close();
        });
        server.start();
        try {
            String base = "http://127.0.0.1:" + server.getAddress().getPort();
            var factory = new SimpleClientHttpRequestFactory();
            factory.setConnectTimeout(Duration.ofSeconds(5));
            factory.setReadTimeout(Duration.ofSeconds(35));
            var http = RestClient.builder().requestFactory(factory).build();
            var presentationHttp = new PresentationConfiguration().presentationHttpClient(http,
                    Duration.ofSeconds(5), Duration.ofSeconds(35));
            var presentation = new PresentationClient(presentationHttp, base,
                    "/rest/knowledge-base/media", "/rest/knowledge-base/projects", "");
            var energo = new IntegraService(http, base, base, "/unused", "/unused", "/unused");
            byte[] bytes = new byte[size];
            for (int i = 0; i < size; i++) bytes[i] = (byte) (i % 251);
            byte[] signature = switch (extension) {
                case "mp4" -> new byte[]{0,0,0,24,102,116,121,112,105,115,111,109};
                case "webm" -> new byte[]{26,69,(byte)223,(byte)163};
                case "gif" -> "GIF89a".getBytes(StandardCharsets.US_ASCII);
                case "png" -> new byte[]{(byte)137,80,78,71,13,10,26,10};
                case "jpg" -> new byte[]{(byte)255,(byte)216,(byte)255};
                default -> "RIFF0000WEBP".getBytes(StandardCharsets.US_ASCII);
            };
            System.arraycopy(signature, 0, bytes, 0, signature.length);
            // Fail if production code starts materializing the entire file with getBytes().
            var file = new MockMultipartFile("file", "Интегра демо." + extension, mime, bytes) {
                @Override public byte[] getBytes() { throw new AssertionError("File must be streamed"); }
            };
            energo.createApplication(new CreateApplication("test", "test", "test", "test"), file);
            Received reference = requests.poll(5, TimeUnit.SECONDS);
            assertThat(reference).isNotNull();
            assertThat(reference.text()).contains("filename=\"Интегра демо." + extension + "\"", "Content-Type: " + mime);
            byte[] referencePart = reference.filePart();
            String part = new String(referencePart, StandardCharsets.ISO_8859_1);
            int payloadStart = part.indexOf("\r\n\r\n") + 4;
            assertThat(java.util.Arrays.copyOfRange(referencePart, payloadStart, referencePart.length)).isEqualTo(bytes);
            boolean media = mime.startsWith("video/") || mime.equals("image/gif");
            if (media) {
                presentation.upload("slide.advantages", file);
                assertRequest(requests.poll(5, TimeUnit.SECONDS), referencePart, "POST", "/rest/knowledge-base/media", "mediaKey", "slide.advantages");
            } else {
                presentation.save(null, "Проект", "Описание", 2, file);
                assertRequest(requests.poll(5, TimeUnit.SECONDS), referencePart, "POST", "/rest/knowledge-base/projects", "title", "Проект");
                presentation.save(1L, "Проект", "Описание", 2, file);
                assertRequest(requests.poll(5, TimeUnit.SECONDS), referencePart, "PUT", "/rest/knowledge-base/projects/1", "sortOrder", "2");
            }
        } finally { server.stop(0); }
    }

    private void assertRequest(Received request, byte[] reference, String method, String path, String field, String value) {
        assertThat(request).isNotNull();
        assertThat(request.method()).isEqualTo(method);
        assertThat(request.path()).isEqualTo(path);
        var type = MediaType.parseMediaType(request.type());
        assertThat(type.isCompatibleWith(MediaType.MULTIPART_FORM_DATA)).isTrue();
        assertThat(type.getParameter("boundary")).isNotBlank();
        assertThat(request.transfer()).isEqualToIgnoringCase("chunked");
        assertThat(request.filePart()).isEqualTo(reference);
        assertThat(request.text()).contains("name=\"" + field + "\"", value, "Content-Type: text/plain")
                .doesNotContain("application/json", "name=\"data\"", "base64");
    }
}
