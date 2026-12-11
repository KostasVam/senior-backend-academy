package academy.pipeline.tracing;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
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
        // Stage "operate": run the request in LogContext.open(...) from its X-Correlation-Id,
        // traceparent and tracestate headers (every tracestate field, combined with ","), close it
        // when the request is done, and return the correlation id used in the X-Correlation-Id
        // response header.
        chain.doFilter(request, response);
    }
}
