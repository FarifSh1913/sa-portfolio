package ru.portfolio.sa.showcase;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.web.servlet.MockMvc;
import static org.hamcrest.Matchers.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
class ShowcasePagesTest {
    @Autowired MockMvc mvc;
    @Test void rootIsCatalogWithoutPersonalProfileOrSidebar() throws Exception {
        mvc.perform(get("/")).andExpect(status().isOk()).andExpect(content().string(allOf(
                containsString("showcase-root"),containsString("bi-book-fill"),containsString("bi-play-fill"),
                containsString("/section/architecture"),not(containsString("profile.png")),not(containsString("class=\"sidebar")))));
    }
    @Test void industryAndKnowledgeBaseRender() throws Exception {
        mvc.perform(get("/industries/7")).andExpect(status().isOk()).andExpect(content().string(containsString("data-industry-id=\"7\"")));
        mvc.perform(get("/knowledge-base")).andExpect(status().isOk()).andExpect(content().string(containsString("p-stage")));
    }
    @Test void allExistingCaseRoutesStillRenderWithoutCatalogStyles() throws Exception {
        for(String path:CaseRoutes.ALLOWED) mvc.perform(get(path)).andExpect(status().isOk())
                .andExpect(content().string(not(containsString("/showcase/catalog.css"))));
    }
    @Test void localIconFontIsServed() throws Exception {
        mvc.perform(get("/showcase/vendor/bootstrap-icons/fonts/bootstrap-icons.woff2")).andExpect(status().isOk());
    }
}
