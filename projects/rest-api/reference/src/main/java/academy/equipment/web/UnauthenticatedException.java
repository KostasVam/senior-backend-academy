package academy.equipment.web;

/** The request names no known user: answered with 401 before anything else happens. */
public class UnauthenticatedException extends RuntimeException {

    public UnauthenticatedException() {
        super("The request does not name a known user.");
    }
}
