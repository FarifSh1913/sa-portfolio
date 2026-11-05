package ru.portfolio.sa.catalog;

import com.fasterxml.jackson.databind.annotation.JsonSerialize;
import com.fasterxml.jackson.databind.JsonSerializer;
import com.fasterxml.jackson.databind.SerializerProvider;
import com.fasterxml.jackson.core.JsonGenerator;
import java.io.IOException;
import com.fasterxml.jackson.databind.JsonNode;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.*;

public final class CatalogModels {
    private CatalogModels() {}
    public static final class DecimalText extends JsonSerializer<BigDecimal> {
        @Override public void serialize(BigDecimal value, JsonGenerator generator, SerializerProvider provider) throws IOException {
            generator.writeString(value.toPlainString());
        }
    }
    public record Product(UUID productId, String name, String article, String code, String unit,
                          String sourceDataVersion, String unitCode, String unitFullName,
                          String countryCode, String countryName, String countryIso2, String countryIso3,
                          long version, String changedAt, String syncedAt) {}
    public record Price(UUID documentId, String documentNumber, String documentDate, Boolean posted,
                        UUID productId, String productName, BigDecimal amount, UUID currencyId,
                        UUID priceTypeId, String priceTypeName, String priceTypeCode, Boolean vatIncluded,
                        UUID responsibleId, String responsibleName, String sourceDataVersion,
                        Long version, String changedAt, String syncedAt) {}
    public record PriceVersions(List<Price> items) {}
    public record Versions(List<Product> items) {}
    public record Key(UUID productId, UUID priceTypeId, UUID characteristicId) {}
    public record Fields(String name, String article, String code, String unit,
                         String priceTypeName, String characteristicName, String currency,
                         @JsonSerialize(using=DecimalText.class) BigDecimal amount, LocalDate effectiveDate) {}
    public record Snapshot(long version, Instant changedAt, Fields fields, JsonNode sourcePayload) {}
    public record Change(Object before, Object after, Instant changedAt,
                         @JsonSerialize(using=DecimalText.class) BigDecimal delta,
                         @JsonSerialize(using=DecimalText.class) BigDecimal percent, String currency) {}
    public record Item(Key key, Fields current, long version, Snapshot previous, boolean lastEventChanged,
                       Instant changedAt, Instant syncedAt, String syncStatus, JsonNode sourcePayload,
                       Map<String,Change> changes) {}
    public record Page<T>(List<T> items, int page, int size, long total) {}
    public record Publication(String entityType, List<UUID> entityIds, List<Key> priceKeys, List<String> marketplaces) {}
    public record Job(UUID id, Key key, String marketplace, String status, String message) {}
    public record Batch(UUID batchId, String entityType, List<String> marketplaces, List<Job> jobs, Instant createdAt) {}
}
