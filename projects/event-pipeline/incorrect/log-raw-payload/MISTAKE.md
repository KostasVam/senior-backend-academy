# Log the raw payload

The listener logs each event as it arrived. That is convenient while debugging, and it writes the
customer's e-mail address into every log line about a placed order. Logs are kept longer, copied
to more systems and readable by more people than the database the address belongs in, so personal
data in them is a leak even when nobody is attacked. The redaction has to happen before the value
reaches the logger: masking the field in the payload, or logging chosen fields instead of the
whole payload.

Rejected by `TraceContextTest.theCustomerEmailNeverAppearsInTheLogs`, which places an order with
a unique address and searches the captured log output for it.
