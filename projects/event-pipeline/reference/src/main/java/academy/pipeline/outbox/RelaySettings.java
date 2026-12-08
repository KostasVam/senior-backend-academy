package academy.pipeline.outbox;

/**
 * @param batchSize the most rows one round reads
 * @param maxAttempts failed publications after which a row is parked as FAILED
 */
public record RelaySettings(int batchSize, int maxAttempts) {

    public RelaySettings {
        if (batchSize < 1 || maxAttempts < 1) {
            throw new IllegalArgumentException("batchSize and maxAttempts must be at least 1");
        }
    }
}
