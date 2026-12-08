package ru.portfolio.sa.showcase;

import java.util.Set;

/** Navigation allowlist, not a local catalog: names and descriptions come from Integra. */
public final class CaseRoutes {
    public static String paths() { return String.join(",", ALLOWED); }
    private CaseRoutes() {}
    public static final Set<String> ALLOWED = Set.of(
            "/section/order-monitoring", "/section/architecture", "/section/artifacts",
            "/section/ai-agent", "/section/evening-plans", "/section/energo",
            "/section/energo-applications", "/section/antistress", "/section/leasing-monitoring",
            "/section/catalog-pricing", "/section/metallurgy", "/section/vet-field");
}
