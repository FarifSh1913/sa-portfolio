package ru.portfolio.sa.dto;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.annotation.JsonAlias;
import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import java.util.UUID;

public final class LeasingMonitoringModels {
    private LeasingMonitoringModels() {}
    public record Query(String clientId) {}
    public record Request(String clientId, UUID requestId) {}
    public record Employee(String fullName, String position, String initials, int notifications, boolean demo) {}
    @JsonIgnoreProperties(ignoreUnknown = true)
    public record Client(String clientId, @JsonAlias("companyName") String name, String inn, String industry, String status,
                         String segment, @JsonAlias("customerSince") String serviceSince, String serviceUntil) {}
    @JsonIgnoreProperties(ignoreUnknown = true)
    public record Summary(BigDecimal totalDebt, BigDecimal overdueAmount, Integer activeContracts) {}
    @JsonIgnoreProperties(ignoreUnknown = true)
    public record Payment(@JsonAlias("contractId") String contractNumber, String paymentDate, BigDecimal amount, String status,
                          @JsonAlias("outstandingAmount") BigDecimal remainingDebt, String contractDate, String endDate, String subject) {}
    @JsonIgnoreProperties(ignoreUnknown = true)
    public record CreditActivity(@JsonAlias("creditContractId") String contractNumber, @JsonAlias("description") String activity,
                                 @JsonAlias("responsibleEmployee") String responsible, String dueDate, String status) {}
    @JsonIgnoreProperties(ignoreUnknown = true)
    public record Revenue(@JsonAlias("year") String period, @JsonAlias("revenue") BigDecimal amount) {}
    @JsonIgnoreProperties(ignoreUnknown = true)
    public record Business(String okved, @JsonAlias("activityName") String activity, BigDecimal annualRevenue, Integer employeeCount,
                           @JsonAlias("reportingYear") String reportingPeriod, @JsonAlias("businessStatus") String status, List<Revenue> revenueHistory) {}
    @JsonIgnoreProperties(ignoreUnknown = true)
    public record Integration(String status, String synchronizedAt, Map<String, String> messageTypes) {}
    @JsonIgnoreProperties(ignoreUnknown = true)
    public record Response(UUID requestId, Client client, Summary summary, List<Payment> leasingPayments,
                           List<CreditActivity> creditActivities, Business clientActivity, Integration integration) {}
}
