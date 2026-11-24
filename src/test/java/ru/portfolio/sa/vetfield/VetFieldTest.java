package ru.portfolio.sa.vetfield;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.*;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.client.RestClient;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.atomic.AtomicReference;
import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

class VetFieldTest {
    HttpServer server; MockMvc mvc;
    AtomicReference<String> captured = new AtomicReference<>(), token = new AtomicReference<>(), key = new AtomicReference<>();
    int upstreamStatus = 200;
    String upstreamBody = "{\"id\":\"draft-1\",\"status\":\"DRAFT\",\"version\":1}";
    @BeforeEach void setup() throws Exception {
        server = HttpServer.create(new InetSocketAddress("127.0.0.1",0),0);
        server.createContext("/vet", exchange -> {
            captured.set(exchange.getRequestMethod()+" "+exchange.getRequestURI()+" "+new String(exchange.getRequestBody().readAllBytes(),StandardCharsets.UTF_8));
            token.set(exchange.getRequestHeaders().getFirst("Authorization"));
            key.set(exchange.getRequestHeaders().getFirst("Idempotency-Key"));
            byte[] bytes = upstreamBody.getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().set("Content-Type","application/json");
            exchange.sendResponseHeaders(upstreamStatus,bytes.length);exchange.getResponseBody().write(bytes);exchange.close();
        });server.start();
        mvc=MockMvcBuilders.standaloneSetup(new VetFieldProxyController(RestClient.create(),new ObjectMapper(),"http://127.0.0.1:"+server.getAddress().getPort()+"/vet","private-token")).build();
    }
    @AfterEach void stop(){if(server!=null)server.stop(0);}
    @Test void queryTokenAndCorrelationStayInTransport() throws Exception {
        mvc.perform(get("/api/vet-field/animals").param("q","001&name").header("X-Correlation-ID","trace-123456"))
            .andExpect(status().isOk()).andExpect(header().string("X-Correlation-ID","trace-123456"))
            .andExpect(header().string("Cache-Control","no-store"));
        assertTrue(captured.get().contains("q=001%26name"));assertEquals("Bearer private-token",token.get());
    }
    @Test void draftsAndFinalizeHaveSeparateEndpointsAndStableKeys() throws Exception {
        mvc.perform(post("/api/vet-field/acts/drafts").header("Idempotency-Key","draft-key-123").contentType(MediaType.APPLICATION_JSON).content("{\"data\":{\"animalId\":\"a1\"}}"))
            .andExpect(status().isOk());assertEquals("draft-key-123",key.get());assertTrue(captured.get().startsWith("POST /vet/acts/drafts"));
        mvc.perform(post("/api/vet-field/acts/draft-1/finalize").header("Idempotency-Key","final-key-123").header("If-Match","1").contentType(MediaType.APPLICATION_JSON).content("{}"))
            .andExpect(status().isOk());assertEquals("final-key-123",key.get());
    }
    @Test void mutationWithoutKeyAndUnknownOperationAreBlocked() throws Exception {
        mvc.perform(post("/api/vet-field/owners").contentType(MediaType.APPLICATION_JSON).content("{}")) .andExpect(status().isBadRequest());
        mvc.perform(post("/api/vet-field/acts").header("Idempotency-Key","test-key-123")) .andExpect(status().isNotFound());
        assertNull(captured.get());assertFalse(VetFieldProxyController.allowed("GET","/../../private"));assertFalse(VetFieldProxyController.allowed("GET","/https://evil.test"));
    }
    @Test void validationAndPermissionErrorsAreNotSuccess() throws Exception {
        for(int code:new int[]{400,401,403,404,409,422,429,500}){
            upstreamStatus=code;upstreamBody="{\"message\":\"secret upstream data\",\"fieldErrors\":{\"name\":\"Обязательное поле\"}}";
            mvc.perform(get("/api/vet-field/owners")).andExpect(status().is(code)).andExpect(jsonPath("$.message").exists())
                .andExpect(content().string(org.hamcrest.Matchers.not(org.hamcrest.Matchers.containsString("secret upstream data"))));
        }
    }
    @Test void missingConfigurationIsExplicitlyUnavailable() throws Exception {
        MockMvc offline=MockMvcBuilders.standaloneSetup(new VetFieldProxyController(RestClient.create(),new ObjectMapper(),"","")).build();
        offline.perform(get("/api/vet-field/context")).andExpect(status().isServiceUnavailable());assertNull(captured.get());
    }
    @Test void passportMultipartIsForwardedAndInvalidFilesAreRejected() throws Exception {
        var photo = new org.springframework.mock.web.MockMultipartFile("file","passport.jpg","image/jpeg",new byte[]{1,2,3});
        mvc.perform(multipart("/api/vet-field/passport/recognize").file(photo).header("Idempotency-Key","ocr-key-123"))
            .andExpect(status().isOk());
        assertTrue(captured.get().startsWith("POST /vet/passport/recognize"));
        assertTrue(captured.get().contains("filename=\"passport.jpg\""));
        captured.set(null);
        var invalid = new org.springframework.mock.web.MockMultipartFile("file","script.html","text/html",new byte[]{1});
        mvc.perform(multipart("/api/vet-field/passport/recognize").file(invalid).header("Idempotency-Key","ocr-key-123"))
            .andExpect(status().isBadRequest());assertNull(captured.get());
    }
    @Test void allPageRoutesUseOnlyIsolatedTemplate() throws Exception {
        MockMvc pages=MockMvcBuilders.standaloneSetup(new VetFieldPageController()).build();
        for(String path:new String[]{"","/animals","/owners","/acts","/acts/new","/acts/a1","/vaccination"})
            pages.perform(get("/section/vet-field"+path)).andExpect(status().isOk()).andExpect(view().name("vet-field/index"));
    }
}
