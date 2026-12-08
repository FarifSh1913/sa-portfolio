package ru.portfolio.sa;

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
class LeasingMonitoringPageTest {
    @Autowired MockMvc mvc;
    @Test void pageRendersSharedSidebarAndIsolatedAssets() throws Exception {
        mvc.perform(get("/section/leasing-monitoring")).andExpect(status().isOk())
                .andExpect(view().name("leasing-monitoring"))
                .andExpect(content().string(allOf(containsString("leasing-monitoring-page"),
                        containsString("/css/leasing-monitoring.css"),containsString("/js/leasing-monitoring.js"),
                        containsString("sidebar-toggle"),containsString("/js/sidebar.js"),
                        containsString("/api/integration/leasing-monitoring"))));
    }
    @Test void existingPageGetsMenuEntryButNoNewStylesOrScripts() throws Exception {
        mvc.perform(get("/section/energo")).andExpect(status().isOk())
                .andExpect(content().string(allOf(containsString("/section/leasing-monitoring"),
                        not(containsString("/css/leasing-monitoring.css")),not(containsString("/js/leasing-monitoring.js")))));
    }
}
