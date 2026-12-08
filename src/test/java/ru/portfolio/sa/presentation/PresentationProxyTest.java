package ru.portfolio.sa.presentation;

import java.nio.charset.StandardCharsets;
import org.junit.jupiter.api.*;
import org.springframework.http.*;
import org.springframework.mock.web.*;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.client.RestClient;
import static org.junit.jupiter.api.Assertions.*;
import static org.hamcrest.Matchers.*;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.*;
import static org.springframework.test.web.client.response.MockRestResponseCreators.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class PresentationProxyTest {
    MockRestServiceServer server;MockMvc mvc;PresentationClient client;
    static final String URL="https://integra.test/rest/knowledge-base";
    static final String PROJECT="{\"id\":1,\"title\":\"Проект\",\"description\":\"Описание\",\"imageFileId\":\"f1\",\"sortOrder\":2}";
    @BeforeEach void setup(){var b=RestClient.builder();server=MockRestServiceServer.bindTo(b).build();client=new PresentationClient(b.build(),"https://integra.test","/rest/knowledge-base/media","/rest/knowledge-base/projects","secret");mvc=MockMvcBuilders.standaloneSetup(new PresentationApiController(client)).build();}
    @AfterEach void verify(){server.verify();}
    @Test void streamsPartialMediaAndForwardsRange()throws Exception{
        server.expect(requestTo(URL+"/media?mediaKey=connector.kafka")).andExpect(header("Range","bytes=0-2")).andExpect(header("Authorization","Bearer secret"))
                .andRespond(withStatus(HttpStatus.PARTIAL_CONTENT).contentType(MediaType.valueOf("video/mp4")).header("Content-Range","bytes 0-2/100").header("Accept-Ranges","bytes").body(new byte[]{1,2,3}));
        var r=mvc.perform(get("/api/presentation/media").param("mediaKey","connector.kafka").header("Range","bytes=0-2")).andExpect(status().isPartialContent()).andReturn().getResponse();
        assertArrayEquals(new byte[]{1,2,3},r.getContentAsByteArray());assertEquals("bytes 0-2/100",r.getHeader("Content-Range"));assertEquals("nosniff",r.getHeader("X-Content-Type-Options"));
    }
    @Test void absentMediaIsEmpty404()throws Exception{
        server.expect(requestTo(URL+"/media?mediaKey=slide.monitoring")).andRespond(withStatus(HttpStatus.NOT_FOUND));
        var r=mvc.perform(get("/api/presentation/media").param("mediaKey","slide.monitoring")).andExpect(status().isNotFound()).andReturn().getResponse();assertEquals(0,r.getContentAsByteArray().length);
    }
    @Test void rejectsHtmlFromUpstream()throws Exception{
        server.expect(requestTo(URL+"/media?mediaKey=connector.http")).andRespond(withSuccess("<script>bad()</script>",MediaType.TEXT_HTML));
        mvc.perform(get("/api/presentation/media").param("mediaKey","connector.http")).andExpect(status().isBadGateway());
    }
    @Test void rejectsArbitraryKeysAndRanges()throws Exception{
        mvc.perform(get("/api/presentation/media").param("mediaKey","https://evil")).andExpect(status().isBadRequest());
        mvc.perform(get("/api/presentation/media").param("mediaKey","slide.advantages").header("Range","bytes=0-1,2-3")).andExpect(status().isBadRequest());
    }
    @Test void uploadsMultipartWithOriginalFilenameAndStableKey()throws Exception{
        server.expect(requestTo(URL+"/media")).andExpect(method(HttpMethod.POST)).andExpect(content().contentTypeCompatibleWith(MediaType.MULTIPART_FORM_DATA))
                .andExpect(content().string(allOf(containsString("name=\"mediaKey\""),containsString("connector.kafka"),containsString("filename=\"demo.gif\""),containsString("Content-Type: image/gif"))))
                .andRespond(withSuccess("{\"mediaKey\":\"connector.kafka\",\"fileId\":\"f\",\"fileName\":\"demo.gif\",\"contentType\":\"image/gif\"}",MediaType.APPLICATION_JSON));
        mvc.perform(multipart("/api/presentation/media").file(new MockMultipartFile("file","demo.gif","image/gif","GIF89atest".getBytes())).param("mediaKey","connector.kafka")).andExpect(status().isOk());
    }
    @Test void rejectsForgedType()throws Exception{
        mvc.perform(multipart("/api/presentation/media").file(new MockMultipartFile("file","demo.mp4","video/mp4","MZexecutable".getBytes())).param("mediaKey","connector.kafka")).andExpect(status().isUnsupportedMediaType());
    }
    @Test void listAndDetailUseProjectsContract()throws Exception{
        server.expect(requestTo(URL+"/projects")).andRespond(withSuccess("["+PROJECT+"]",MediaType.APPLICATION_JSON));
        mvc.perform(get("/api/presentation/projects")).andExpect(status().isOk()).andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath("$[0].sortOrder").value(2));
        server.reset();server.expect(requestTo(URL+"/projects/1")).andRespond(withSuccess(PROJECT,MediaType.APPLICATION_JSON));mvc.perform(get("/api/presentation/projects/1")).andExpect(status().isOk());
    }
    @Test void createAndUpdateKeepFileOptionalOnlyOnUpdate()throws Exception{
        byte[] png=new byte[]{(byte)137,80,78,71,13,10,26,10};
        server.expect(requestTo(URL+"/projects")).andExpect(method(HttpMethod.POST)).andRespond(withStatus(HttpStatus.CREATED).contentType(MediaType.APPLICATION_JSON).body(PROJECT));
        mvc.perform(multipart("/api/presentation/projects").file(new MockMultipartFile("file","p.png","image/png",png)).param("title","Проект").param("description","Описание").param("sortOrder","2")).andExpect(status().isCreated());
        server.reset();server.expect(requestTo(URL+"/projects/1")).andExpect(method(HttpMethod.PUT)).andExpect(content().string(not(containsString("filename=")))).andRespond(withSuccess(PROJECT,MediaType.APPLICATION_JSON));
        mvc.perform(multipart(HttpMethod.PUT,"/api/presentation/projects/1").param("title","Проект").param("description","Описание").param("sortOrder","2")).andExpect(status().isOk());
    }
    @Test void deleteMustSucceedUpstream()throws Exception{
        server.expect(requestTo(URL+"/projects/1")).andExpect(method(HttpMethod.DELETE)).andRespond(withStatus(HttpStatus.CONFLICT).body("private upstream detail"));
        var r=mvc.perform(delete("/api/presentation/projects/1")).andExpect(status().isConflict()).andReturn().getResponse();assertFalse(r.getContentAsString().contains("private upstream"));
    }
    @Test void delete204()throws Exception{
        server.expect(requestTo(URL+"/projects/1")).andExpect(method(HttpMethod.DELETE)).andRespond(withStatus(HttpStatus.NO_CONTENT));mvc.perform(delete("/api/presentation/projects/1")).andExpect(status().isNoContent());
    }
    @Test void forbiddenAndCrossSiteAreNotSuccess()throws Exception{
        mvc.perform(delete("/api/presentation/projects/1").header("Sec-Fetch-Site","cross-site")).andExpect(status().isForbidden());
        server.expect(requestTo(URL+"/projects")).andRespond(withStatus(HttpStatus.FORBIDDEN));mvc.perform(get("/api/presentation/projects")).andExpect(status().isForbidden());
    }
    @Test void invalidProjectResponseIsError()throws Exception{
        server.expect(requestTo(URL+"/projects")).andRespond(withSuccess("[{}]",MediaType.APPLICATION_JSON));mvc.perform(get("/api/presentation/projects")).andExpect(status().isBadGateway());
    }
}
