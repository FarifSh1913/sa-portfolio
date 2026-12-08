package ru.portfolio.sa.presentation;

import java.net.URI;
import java.net.http.*;
import java.nio.file.*;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.web.multipart.MultipartFile;
import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

/** Real servlet parsing and configurable limits, not MockMvc's already parsed multipart. */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = {
        "spring.servlet.multipart.max-file-size=12MB", "spring.servlet.multipart.max-request-size=13MB"})
class PresentationMultipartLimitTest {
    @LocalServerPort int port;
    @TempDir Path directory;
    @MockitoBean PresentationClient client;

    @Test void acceptsAboveFormerMediaLimitAndRejectsInfrastructureOverflow() throws Exception {
        when(client.upload(eq("slide.advantages"), any(MultipartFile.class))).thenAnswer(invocation -> {
            MultipartFile file = invocation.getArgument(1);
            assertThat(file.getSize()).isEqualTo(11 * 1024 * 1024);
            assertThat(file.getOriginalFilename()).isEqualTo("demo.mp4");
            assertThat(file.getContentType()).isEqualTo("video/mp4");
            return new PresentationModels.MediaUpload("slide.advantages", "test", "demo.mp4", "video/mp4");
        });
        assertThat(upload(11 * 1024 * 1024).statusCode()).isEqualTo(200);
        var rejected = upload(12 * 1024 * 1024 + 1);
        assertThat(rejected.statusCode()).isEqualTo(413);
        verify(client, times(1)).upload(eq("slide.advantages"), any(MultipartFile.class));
    }

    private HttpResponse<String> upload(int size) throws Exception {
        Path file = directory.resolve("video.bin");
        try (var output = new java.io.RandomAccessFile(file.toFile(), "rw")) { output.setLength(size); }
        String boundary = "presentation-limit-test";
        String prefix = "--" + boundary + "\r\nContent-Disposition: form-data; name=\"mediaKey\"\r\n\r\nslide.advantages\r\n--"
                + boundary + "\r\nContent-Disposition: form-data; name=\"file\"; filename=\"demo.mp4\"\r\nContent-Type: video/mp4\r\n\r\n";
        var body = HttpRequest.BodyPublishers.concat(HttpRequest.BodyPublishers.ofString(prefix),
                HttpRequest.BodyPublishers.ofFile(file), HttpRequest.BodyPublishers.ofString("\r\n--" + boundary + "--\r\n"));
        try (var http = HttpClient.newHttpClient()) {
            return http.send(HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + port + "/api/presentation/media"))
                    .header("Content-Type", "multipart/form-data; boundary=" + boundary).POST(body).build(),
                    HttpResponse.BodyHandlers.ofString());
        }
    }
}
