package academy.pipeline.tracing;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.Collections;
import java.util.List;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

/**
 * The producer's edge: every HTTP request runs in a context opened from its
 * {@code X-Correlation-Id}, {@code traceparent} and {@code tracestate} headers (or new ones), and
 * the response says which correlation id was used, so a caller can quote it. The scope restores
 * the MDC when the request is done, before the container's thread serves another one.
 */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE)
public class CorrelationFilter extends OncePerRequestFilter {

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        try (LogContext.Scope scope = LogContext.open(
                request.getHeader(LogContext.HTTP_CORRELATION_HEADER),
                request.getHeader(LogContext.TRACEPARENT_HEADER),
                tracestate(request))) {
            response.setHeader(LogContext.HTTP_CORRELATION_HEADER, LogContext.correlationId().orElseThrow());
            chain.doFilter(request, response);
        }
    }

    /** Every tracestate field, combined in order as the specification requires; null if none. */
    private static String tracestate(HttpServletRequest request) {
        List<String> fields = Collections.list(request.getHeaders(LogContext.TRACESTATE_HEADER));
        return fields.isEmpty() ? null : String.join(",", fields);
    }
}
