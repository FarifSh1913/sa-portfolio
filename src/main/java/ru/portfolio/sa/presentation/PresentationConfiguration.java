package ru.portfolio.sa.presentation;

import java.time.Duration;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.web.client.RestClient;

@Configuration
public class PresentationConfiguration {
    @Bean(defaultCandidate = false)
    RestClient presentationHttpClient(@Qualifier("integraHttpClient") RestClient integraHttpClient,
            @Value("${presentation.connect-timeout}") Duration connectTimeout,
            @Value("${presentation.read-timeout}") Duration readTimeout) {
        if (connectTimeout.isNegative() || connectTimeout.isZero()
                || readTimeout.isNegative() || readTimeout.isZero()) {
            throw new IllegalArgumentException("Presentation HTTP timeouts must be positive");
        }
        // Same streaming request factory as Energo; its client and timeouts remain unchanged.
        var factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(connectTimeout);
        factory.setReadTimeout(readTimeout);
        return integraHttpClient.mutate().requestFactory(factory).build();
    }
}
