package academy.equipment.service;

public class UnknownCategoryException extends RuntimeException {

    private final String code;

    public UnknownCategoryException(String code) {
        super("There is no category with the code '" + code + "'.");
        this.code = code;
    }

    public String code() {
        return code;
    }
}
