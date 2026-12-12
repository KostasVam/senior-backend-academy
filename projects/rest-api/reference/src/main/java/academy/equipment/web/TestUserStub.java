package academy.equipment.web;

import academy.equipment.service.Caller;
import java.util.Map;
import org.springframework.core.MethodParameter;
import org.springframework.web.bind.support.WebDataBinderFactory;
import org.springframework.web.context.request.NativeWebRequest;
import org.springframework.web.method.support.HandlerMethodArgumentResolver;
import org.springframework.web.method.support.ModelAndViewContainer;

/**
 * THIS IS NOT AUTHENTICATION. A synthetic identity for the tenant-isolation stage: the
 * {@code X-Test-User} header names one of three fixed test users, and any client can send any
 * of them. It stands in for what a verified identity would supply (for example the subject and
 * a tenant claim of an access token checked by an OAuth 2.0 resource server), so that the
 * project can practise authorization without building authentication. Never deploy it.
 *
 * <p>What it does model correctly: the tenant comes from the identity, on the server, and from
 * nothing else in the request. A tenant id in a header, a query parameter or the body is not
 * read at all. A missing or unknown user is refused with 401 before the controller method runs,
 * for every method that takes a {@code Caller}. A method that forgets the parameter gets no check
 * at all: this resolver supplies the identity, it does not guard the API. A filter or
 * {@code HandlerInterceptor} that refuses every {@code /api/**} request without a known user
 * would fail closed instead.
 */
public class TestUserStub implements HandlerMethodArgumentResolver {

    public static final String HEADER = "X-Test-User";

    /** Test users and their tenants; the tenant ids are those inserted by the V2 migration. */
    private static final Map<String, Caller> USERS = Map.of(
            "alice", new Caller("alice", 1L), // acme
            "bob", new Caller("bob", 1L), // acme
            "carol", new Caller("carol", 2L)); // globex

    @Override
    public boolean supportsParameter(MethodParameter parameter) {
        return parameter.getParameterType() == Caller.class;
    }

    @Override
    public Caller resolveArgument(
            MethodParameter parameter, ModelAndViewContainer mav, NativeWebRequest request, WebDataBinderFactory binders) {
        String name = request.getHeader(HEADER);
        Caller caller = name == null ? null : USERS.get(name);
        if (caller == null) {
            throw new UnauthenticatedException();
        }
        return caller;
    }
}
