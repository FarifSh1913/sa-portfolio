package ru.portfolio.sa.vetfield;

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
class VetFieldPageTest {
    @Autowired MockMvc mvc;
    @Test void pageRendersIsolatedAssetsAndNoServerCredentials() throws Exception {
        mvc.perform(get("/section/vet-field")).andExpect(status().isOk()).andExpect(content().string(allOf(
                containsString("/vet-field/styles.css"), containsString("/vet-field/app.js"), containsString("/api/vet-field"),
                not(containsString("VET_FIELD_INTEGRA_TOKEN")),not(containsString("/css/app.css")))));
    }
    @Test void existingPageOnlyGetsNavigationEntry() throws Exception {
        mvc.perform(get("/section/energo")).andExpect(status().isOk()).andExpect(content().string(allOf(
                containsString("/section/vet-field"),not(containsString("/vet-field/styles.css")),not(containsString("/vet-field/app.js")))));
    }
}
