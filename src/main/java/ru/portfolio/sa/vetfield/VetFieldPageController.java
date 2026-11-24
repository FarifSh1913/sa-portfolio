package ru.portfolio.sa.vetfield;

import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.GetMapping;

@Controller
public class VetFieldPageController {
    @GetMapping({"/section/vet-field", "/section/vet-field/animals", "/section/vet-field/owners",
            "/section/vet-field/acts", "/section/vet-field/acts/new", "/section/vet-field/acts/{id}",
            "/section/vet-field/vaccination"})
    public String page() { return "vet-field/index"; }
}
