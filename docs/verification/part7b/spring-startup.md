# Part 7B verification: Spring Boot start-up failures (Spring Boot 4.2.0)

Date: 2026-12-12. Package P7B.1, gap `GAP-FWK-STARTUP-FAILURE-DIAGNOSIS`. Evidence behind the lesson `spring-startup-failure-diagnosis` and the questions `spring-container-050` and `spring-container-051`.

## Environment

| Item         | Version                                                                                                |
| ------------ | ------------------------------------------------------------------------------------------------------ |
| Spring Boot  | 4.2.0 (same parent as `projects/rest-api/reference/pom.xml`); Spring Framework 7.1.0 from the Boot BOM |
| JDK          | Temurin 21.0.5+11-LTS (`JAVA_HOME` set explicitly; the default `java` is 17)                           |
| Maven        | 3.9.10, offline (`-o`), local repository as configured by `MAVEN_OPTS`                                 |
| Dependencies | `spring-boot-starter` only: no web server, no database                                                 |
| OS           | Windows 11 Pro (10.0.22000)                                                                            |

## Project and method

`spring-startup/` is a tiny separate Spring Boot application. Each scenario is its own `@SpringBootApplication` main class in its own package, so component scanning sees only that scenario's beans. `run.py` runs every scenario with `mvn -q -o spring-boot:run -Dspring-boot.run.main-class=...` and writes the complete output to `spring-startup/output/<scenario>.txt`, with the absolute project path replaced by `<project>` and the user name by `<user>`; nothing else is changed. Two main classes (`CycleApplication`, `MissingBeanApplication`) catch the start-up failure and print the exception class of every link in the cause chain (`cause: ...` lines), because the failure report does not print class names.

```
cd docs/verification/part7b/spring-startup
JAVA_HOME="C:/Program Files/Eclipse Adoptium/jdk-21.0.5.11-hotspot" mvn -q -o compile
python run.py            # all scenarios; or: python run.py 6-missing-bean
```

Every `spring-boot:run` process ended by itself (exit code recorded in each output file); `target/` was deleted afterwards.

## Scenarios and observed output

| #   | Scenario                                                                                                                                                  | Exit | Observed result                                                                                                                                                                                  |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------- | ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | `OrderService(PaymentService)` and `PaymentService(OrderService)`, constructor injection                                                                  | 1    | cycle failure analysis (below); cause chain `UnsatisfiedDependencyException` → `UnsatisfiedDependencyException` → `BeanCurrentlyInCreationException`                                             |
| 2   | scenario 1 with `--spring.main.allow-circular-references=true`                                                                                            | 1    | still fails; Action text changes to "Despite circular references being allowed, the dependency cycle between beans could not be broken. Update your application to remove the dependency cycle." |
| 3   | the same cycle through `@Autowired` fields                                                                                                                | 1    | same failure analysis; the cycle box names the fields                                                                                                                                            |
| 4   | scenario 3 with `--spring.main.allow-circular-references=true`                                                                                            | 0    | `Started FieldCycleApplication in 0.704 seconds`; `STARTED: charged order-7`                                                                                                                     |
| 5   | scenario 1 with `@Lazy` on `PaymentService`'s constructor parameter                                                                                       | 0    | starts; `injected OrderService is a academy.verification.startup.lazycycle.OrderService$$SpringCGLIB$$0`; `charged order-7`                                                                      |
| 6   | `CheckoutService(TaxRateClient)`; the only implementation has `@ConditionalOnProperty(name = "tax.client.enabled", havingValue = "true")`, property unset | 1    | missing-bean failure analysis (below); cause chain `UnsatisfiedDependencyException` → `NoSuchBeanDefinitionException`                                                                            |
| 7   | `@ConfigurationProperties("checkout") record CheckoutProperties(Duration paymentTimeout, int maxItems)` with `--checkout.payment-timeout=30sec`           | 1    | binding failure analysis (below)                                                                                                                                                                 |
| 8   | scenario 6 with `--debug`                                                                                                                                 | 1    | the condition evaluation report lists `HttpTaxRateClient` under negative matches (below)                                                                                                         |

### Scenario 1, constructor cycle (`output/1-constructor-cycle.txt`, trimmed: the two INFO start lines are omitted)

```
WARN ... s.c.a.AnnotationConfigApplicationContext : Exception encountered during context initialization - cancelling refresh attempt: org.springframework.beans.factory.UnsatisfiedDependencyException: Error creating bean with name 'orderService' defined in file [<project>\target\classes\academy\verification\startup\cycle\OrderService.class]: Unsatisfied dependency expressed through constructor parameter 0: Error creating bean with name 'paymentService' defined in file [<project>\target\classes\academy\verification\startup\cycle\PaymentService.class]: Unsatisfied dependency expressed through constructor parameter 0: Error creating bean with name 'orderService': Requested bean is currently in creation: Is there an unresolvable circular reference or an asynchronous initialization dependency?
...
***************************
APPLICATION FAILED TO START
***************************

Description:

The dependencies of some of the beans in the application context form a cycle:

┌─────┐
|  orderService defined in file [<project>\target\classes\academy\verification\startup\cycle\OrderService.class]
↑     ↓
|  paymentService defined in file [<project>\target\classes\academy\verification\startup\cycle\PaymentService.class]
└─────┘


Action:

Relying upon circular references is discouraged and they are prohibited by default. Update your application to remove the dependency cycle between beans. As a last resort, it may be possible to break the cycle automatically by setting spring.main.allow-circular-references to true.

cause: org.springframework.beans.factory.UnsatisfiedDependencyException
cause: org.springframework.beans.factory.UnsatisfiedDependencyException
cause: org.springframework.beans.factory.BeanCurrentlyInCreationException
```

Observed: on Spring Boot 4.2.0 the "Relying upon circular references is discouraged" Action is printed for a constructor cycle too, although allowing circular references does not resolve a constructor cycle (scenario 2).

### Scenario 3, field cycle (cycle box only)

```
┌─────┐
|  orderService (field private academy.verification.startup.fieldcycle.PaymentService academy.verification.startup.fieldcycle.OrderService.payments)
↑     ↓
|  paymentService (field private academy.verification.startup.fieldcycle.OrderService academy.verification.startup.fieldcycle.PaymentService.orders)
└─────┘
```

### Scenario 6, missing bean (`output/6-missing-bean.txt`, trimmed)

```
WARN ... Exception encountered during context initialization - cancelling refresh attempt: org.springframework.beans.factory.UnsatisfiedDependencyException: Error creating bean with name 'checkoutService' defined in file [<project>\target\classes\academy\verification\startup\missing\CheckoutService.class]: Unsatisfied dependency expressed through constructor parameter 0: No qualifying bean of type 'academy.verification.startup.missing.TaxRateClient' available: expected at least 1 bean which qualifies as autowire candidate. Dependency annotations: {}
...
***************************
APPLICATION FAILED TO START
***************************

Description:

Parameter 0 of constructor in academy.verification.startup.missing.CheckoutService required a bean of type 'academy.verification.startup.missing.TaxRateClient' that could not be found.


Action:

Consider defining a bean of type 'academy.verification.startup.missing.TaxRateClient' in your configuration.

cause: org.springframework.beans.factory.UnsatisfiedDependencyException
cause: org.springframework.beans.factory.NoSuchBeanDefinitionException
```

The report does not mention the conditional implementation. The `--debug` run (scenario 8, `output/8-missing-bean-debug.txt`) does, in the negative matches of the condition evaluation report:

```
   HttpTaxRateClient:
      Did not match:
         - @ConditionalOnProperty (tax.client.enabled=true) did not find property 'tax.client.enabled' (OnPropertyCondition)
```

### Scenario 7, property binding (`output/7-binding-failure.txt`, failure report only)

```
Description:

Failed to bind properties under 'checkout.payment-timeout' to java.time.Duration:

    Property: checkout.payment-timeout
    Value: "30sec"
    Origin: "checkout.payment-timeout" from property source "commandLineArgs"
    Reason: failed to convert java.lang.String to java.time.Duration (caused by java.lang.IllegalArgumentException: '30sec' is not a valid duration)

Action:

Update your application's configuration
```

## What the runs establish

- The failure report's Description names the beans in the cycle and how each depends on the next (constructor parameter or field). Fixing means changing that design, not the start-up settings.
- `spring.main.allow-circular-references=true` made the field cycle start (scenario 4) and did nothing for the constructor cycle (scenario 2). It does not remove the cycle; it lets the container inject a not-yet-fully-initialized bean into the other, the "chicken-and-egg" case the Spring Framework reference describes.
- `@Lazy` on one constructor parameter made the constructor cycle start (scenario 5) by injecting a CGLIB lazy-resolution proxy. The cycle is still there; the target is resolved on first call. The `@Lazy` Javadoc warns that such a proxy is always injected and a missing target is only found "through an exception on invocation".
- A missing bean whose implementation is behind a condition is reported as simply missing; `--debug` shows why the candidate was excluded.
- A binding failure names the property, the value, its origin and the reason.

## Primary sources

- Spring Boot reference, Startup Failure (FailureAnalyzers, `APPLICATION FAILED TO START`, `--debug` for the conditions report): https://docs.spring.io/spring-boot/reference/features/spring-application.html#features.spring-application.startup-failure
- Spring Boot reference, Lazy Initialization (lazy beans delay the discovery of problems): https://docs.spring.io/spring-boot/reference/features/spring-application.html#features.spring-application.lazy-initialization
- Spring Boot 2.6 release notes, "Circular References Prohibited by Default" (`spring.main.allow-circular-references`): https://github.com/spring-projects/spring-boot/wiki/Spring-Boot-2.6-Release-Notes#circular-references-prohibited-by-default
- Spring Framework reference, Dependency Resolution Process, circular dependencies and `BeanCurrentlyInCreationException`: https://docs.spring.io/spring-framework/reference/core/beans/dependencies/factory-collaborators.html#beans-dependency-resolution
- Spring Framework Javadoc, `@Lazy` on injection points (lazy-resolution proxy): https://docs.spring.io/spring-framework/docs/current/javadoc-api/org/springframework/context/annotation/Lazy.html
- Spring Boot reference, Converting Durations (`10s`; units ns, us, ms, s, m, h, d): https://docs.spring.io/spring-boot/reference/features/external-config.html#features.external-config.typesafe-configuration-properties.conversion.durations

## Limits

- One machine and OS; no web server or database auto-configuration, so the reports are free of unrelated beans. In a real service the cycle box can have more than two beans.
- The `@Lazy` and allow-circular runs show that start-up succeeds; they do not show a later runtime failure, because these beans have no initialization-order dependency. The argument against those workarounds rests on the cited documentation and on the design reasoning, not on an observed runtime failure.
