package ru.portfolio.sa;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.web.servlet.MockMvc;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;
import static org.hamcrest.Matchers.containsString;

@SpringBootTest
@AutoConfigureMockMvc
class EstimationPageTest {
    @Autowired MockMvc mvc;
    @Test void staticPageAndModulesAreServedWithoutNewController() throws Exception {
        mvc.perform(get("/section/estimation/index.html")).andExpect(status().isOk())
                .andExpect(result -> org.junit.jupiter.api.Assertions.assertTrue(
                        result.getResponse().getContentAsString(java.nio.charset.StandardCharsets.UTF_8)
                                .contains("Оценка — SA Portfolio")));
        mvc.perform(get("/estimation/app.mjs")).andExpect(status().isOk())
                .andExpect(content().string(containsString("./calculation.mjs")));
        mvc.perform(get("/estimation/data/knowledge.json")).andExpect(status().isOk());
        mvc.perform(get("/estimation/vendor/xlsx.full.min.js")).andExpect(status().isOk());
    }
    @Test void existingSidebarLinksToFrontendSection() throws Exception {
        mvc.perform(get("/section/order-monitoring")).andExpect(status().isOk())
                .andExpect(content().string(containsString("/section/estimation/index.html")))
                .andExpect(content().string(containsString("Мониторинг заказов")));
    }
}
