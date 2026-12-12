import { defineLessons } from '../define'

/**
 * Reading Spring Boot start-up failures: a dependency cycle, a missing bean and a property that
 * does not bind. Every output excerpt is real Spring Boot 4.2.0 output on JDK 21.0.5 from
 * docs/verification/part7b/spring-startup/ (record: docs/verification/part7b/spring-startup.md),
 * with the absolute project path shown as <project>.
 */
export default defineLessons([
  {
    id: 'spring-startup-failure-diagnosis',
    title: 'Reading Spring Boot start-up failures: cycles, missing beans, bad properties',
    objectives: [{ concept: 'dependency-injection-and-inversion', objective: 'di-startup-failures' }],
    level: 3,
    prerequisites: ['interfaces-and-contracts'],
    minutes: 40,
    segments: [
      {
        id: 'before-you-start',
        type: 'prerequisites',
        title: 'What this lesson builds on',
        concepts: ['interfaces-and-contracts'],
      },
      {
        id: 'quick-check',
        type: 'diagnostic',
        title: 'Quick check: how the container picks a bean',
        items: [{ kind: 'question', id: 'spring-container-004' }],
      },
      {
        id: 'startup-explained',
        type: 'explanation',
        title: 'Why Spring fails at start-up, and how to read what it prints',
        depths: {
          refresher: [
            '- Singleton beans are created and wired **during start-up**, so wiring mistakes stop the application before it takes traffic. That is a feature.',
            '- Read the **APPLICATION FAILED TO START** block first: *Description* says what is wrong, *Action* suggests a change. It comes from a Spring Boot `FailureAnalyzer`.',
            '- The WARN line above it is the exception chain: each "Error creating bean with name ..." is one level of "needed by".',
            '- A **cycle** is a design problem: break the dependency. `@Lazy` and `spring.main.allow-circular-references=true` make it start; they do not remove the cycle.',
            '- A **missing bean** often has an implementation that a condition switched off. `--debug` prints the condition evaluation report.',
            '- A **binding failure** names the property, the value, where it came from and why it did not convert.',
          ].join('\n'),
          foundational: [
            'When a Spring Boot application starts, the container scans for components, registers a bean definition for each, and then creates every singleton bean and gives it its dependencies. To create `OrderService` it must first have a `PaymentService` to pass to the constructor, so it creates that first, and so on down the graph. Configuration properties are bound to their typed objects in the same phase.',
            '',
            'So three kinds of mistakes surface the moment the application starts, rather than at the first request:',
            '',
            '- **a cycle**: two or more beans need each other to be created first;',
            '- **a missing bean**: something asks for a type nobody provides, often because the provider is conditional;',
            '- **a property that does not bind**: a value cannot be converted to the declared type.',
            '',
            'Failing here is what you want: a pod that fails to start never receives traffic, and the rollout stops. The skill is reading the output quickly and fixing the cause rather than the symptom.',
          ].join('\n'),
          mechanism: [
            '**Two layers of output.** The container throws a `BeanCreationException` subtype that is logged as one long WARN line: every "Error creating bean with name \'x\' ...: Unsatisfied dependency expressed through constructor parameter 0:" is one hop in the dependency chain, and the last clause is the root (for a cycle, "Requested bean is currently in creation", the message of `BeanCurrentlyInCreationException`). Spring Boot then passes the exception to its `FailureAnalyzer`s; the first that recognises it prints the APPLICATION FAILED TO START block with a Description and an Action (Spring Boot reference, Startup Failure). Only the outermost exception class is printed (in the WARN line, for example `UnsatisfiedDependencyException` or `ConfigurationPropertiesBindException`); the observed runs printed the rest of the chain separately (`UnsatisfiedDependencyException` wrapping `BeanCurrentlyInCreationException` or `NoSuchBeanDefinitionException`).',
            '',
            '**Cycles.** With constructor injection, neither bean can be constructed without the other, and the container detects this and throws `BeanCurrentlyInCreationException` (Spring Framework reference, Dependency Resolution Process). With field or setter injection the container *could* create one bean, inject it half-initialized into the other, and finish later. Since Spring Boot 2.6 that is prohibited by default; `spring.main.allow-circular-references=true` re-enables it (Spring Boot 2.6 release notes). In the observed runs on Boot 4.2.0, the flag let the field cycle start and did nothing for the constructor cycle, whose Action then read "Despite circular references being allowed, the dependency cycle between beans could not be broken."',
            '',
            '**`@Lazy` on an injection point** makes the container inject a lazy-resolution proxy instead of the bean (the `@Lazy` Javadoc). The constructor cycle then starts, because the proxy needs nothing yet. The cycle is still there, and the Javadoc warns that a missing target is discovered only "through an exception on invocation".',
            '',
            '**Missing beans.** "required a bean of type ... that could not be found" means no bean definition of that type survived registration. A class with `@Component` and a condition such as `@ConditionalOnProperty` is skipped when the condition fails, and the failure report does not say so. Running with `--debug` prints the condition evaluation report, whose negative matches list the skipped class and the reason.',
            '',
            '**Binding.** `@ConfigurationProperties` binding converts strings to the declared types. A `Duration` accepts milliseconds as a number, ISO-8601, or a value with a unit such as `10s` (units `ns`, `us`, `ms`, `s`, `m`, `h`, `d`). The binding failure report shows the property, the value, its origin (file, environment variable, command line) and the conversion error.',
          ].join('\n'),
          production: [
            '- **Read the Description, then the code it names.** It gives bean names and the exact constructor parameter or field. That is usually all you need.',
            '- **Break cycles by moving responsibility**: extract the shared logic into a third bean, return a result instead of calling back, or publish an event. A cycle usually means one class does two jobs.',
            '- **Never ship `allow-circular-references=true` or `@Lazy` as the fix.** They change when the problem shows up, not whether it exists, and they hide the next cycle someone adds.',
            '- **Conditional beans need an explicit default**: if a feature flag can turn the real client off, provide the fallback bean for the off case, or make the dependent bean conditional too.',
            "- **Fail fast in the pipeline**: a context-loading test (`@SpringBootTest` with the production profile's properties) catches all three kinds before deployment.",
            '- Global `spring.main.lazy-initialization=true` has the same trade-off: the Spring Boot reference notes that it can delay the discovery of a problem until the bean is first used.',
          ].join('\n'),
        },
        simplifications: [
          'Only singleton beans in one application context are discussed; scopes, parent contexts and AOT processing are left out.',
          'The observed runs use spring-boot-starter only, so the reports contain no web or data auto-configuration.',
        ],
      },
      {
        id: 'failure-table',
        type: 'diagram',
        title: 'Three start-up failures at a glance',
        purpose:
          'Notice that the tempting change in the last column makes the application start without changing the cause.',
        exhibit: {
          id: 'startup-failures',
          kind: 'table',
          title: 'Observed on Spring Boot 4.2.0 (docs/verification/part7b/spring-startup.md)',
          columns: [
            'Failure',
            'Root exception (observed)',
            'Report says',
            'Look at',
            'Tempting change that is not a fix',
          ],
          rows: [
            [
              'Dependency cycle',
              'BeanCurrentlyInCreationException inside UnsatisfiedDependencyException',
              'The dependencies of some of the beans in the application context form a cycle',
              'The beans and injection points in the cycle box',
              '@Lazy, or spring.main.allow-circular-references=true',
            ],
            [
              'Missing bean',
              'NoSuchBeanDefinitionException inside UnsatisfiedDependencyException',
              'Parameter 0 of constructor in ... required a bean of type ... that could not be found',
              'Who should provide the type; --debug negative matches',
              '@Lazy or an optional injection point that lets it start',
            ],
            [
              'Property does not bind',
              'ConfigurationPropertiesBindException (logged)',
              'Failed to bind properties under ... to java.time.Duration',
              'Property, value, origin and reason',
              'ignoreInvalidFields, or a String field parsed by hand',
            ],
          ],
        },
        alt: 'A table of three start-up failures. A dependency cycle has BeanCurrentlyInCreationException inside UnsatisfiedDependencyException; the report says the dependencies of some beans form a cycle; look at the beans and injection points in the cycle box; the tempting non-fix is @Lazy or allow-circular-references. A missing bean has NoSuchBeanDefinitionException inside UnsatisfiedDependencyException; the report says a constructor parameter required a bean that could not be found; look at who should provide the type and the debug negative matches; the tempting non-fix is @Lazy or an optional injection point. A property that does not bind logs ConfigurationPropertiesBindException; the report says it failed to bind the property to Duration; look at the property, value, origin and reason; the tempting non-fix is ignoreInvalidFields or parsing a String by hand.',
      },
      {
        id: 'worked-cycle',
        type: 'worked-example',
        title: 'Worked example: a cycle between orders and payments',
        problem:
          '`OrderService` takes a `PaymentService` in its constructor to charge an order; `PaymentService` takes an `OrderService` in its constructor to mark the order paid. The application does not start. Read the output (trimmed from observed: Spring Boot 4.2.0, JDK 21.0.5) and fix the cause.',
        assumptions: [
          'Both classes are `@Service` beans found by component scanning; there are no other beans.',
          "The INFO start-up lines and Maven's own error lines are trimmed; the absolute project path is shown as <project>.",
        ],
        steps: [
          {
            text: 'Read the failure report and the cause chain (trimmed from observed; the `cause:` lines are printed by the `main` method of the demo, which lists the exception classes, not by Spring).',
            why: 'The Description names both beans and the box shows the direction of each dependency; the cause chain confirms the root is `BeanCurrentlyInCreationException`.',
            code: {
              language: 'plaintext',
              code: "2026-12-12T11:27:29.699+02:00  WARN 10620 --- [           main] s.c.a.AnnotationConfigApplicationContext : Exception encountered during context initialization - cancelling refresh attempt: org.springframework.beans.factory.UnsatisfiedDependencyException: Error creating bean with name 'orderService' defined in file [<project>\\target\\classes\\academy\\verification\\startup\\cycle\\OrderService.class]: Unsatisfied dependency expressed through constructor parameter 0: Error creating bean with name 'paymentService' defined in file [<project>\\target\\classes\\academy\\verification\\startup\\cycle\\PaymentService.class]: Unsatisfied dependency expressed through constructor parameter 0: Error creating bean with name 'orderService': Requested bean is currently in creation: Is there an unresolvable circular reference or an asynchronous initialization dependency?\n\n***************************\nAPPLICATION FAILED TO START\n***************************\n\nDescription:\n\nThe dependencies of some of the beans in the application context form a cycle:\n\n┌─────┐\n|  orderService defined in file [<project>\\target\\classes\\academy\\verification\\startup\\cycle\\OrderService.class]\n↑     ↓\n|  paymentService defined in file [<project>\\target\\classes\\academy\\verification\\startup\\cycle\\PaymentService.class]\n└─────┘\n\n\nAction:\n\nRelying upon circular references is discouraged and they are prohibited by default. Update your application to remove the dependency cycle between beans. As a last resort, it may be possible to break the cycle automatically by setting spring.main.allow-circular-references to true.\n\ncause: org.springframework.beans.factory.UnsatisfiedDependencyException\ncause: org.springframework.beans.factory.UnsatisfiedDependencyException\ncause: org.springframework.beans.factory.BeanCurrentlyInCreationException",
            },
            state: 'Cycle: orderService → paymentService → orderService, both through constructor parameter 0.',
          },
          {
            text: 'Try the two settings the Action and the internet suggest, and look at what actually happens (observed: last lines of each run).',
            why: 'Seeing what the workarounds do makes clear why they are not fixes: one does nothing for a constructor cycle, the other starts the application with the cycle still in place.',
            code: {
              language: 'plaintext',
              code: "# constructor cycle, --spring.main.allow-circular-references=true (exit code 1)\nAction:\nDespite circular references being allowed, the dependency cycle between beans could not be broken. Update your application to remove the dependency cycle.\ncause: org.springframework.beans.factory.UnsatisfiedDependencyException\ncause: org.springframework.beans.factory.UnsatisfiedDependencyException\ncause: org.springframework.beans.factory.BeanCurrentlyInCreationException\n\n# the same cycle with @Autowired fields, default settings (exit code 1)\nAction:\nRelying upon circular references is discouraged and they are prohibited by default. Update your application to remove the dependency cycle between beans. As a last resort, it may be possible to break the cycle automatically by setting spring.main.allow-circular-references to true.\n\n# field cycle with --spring.main.allow-circular-references=true (exit code 0)\n2026-12-12T11:27:41.285+02:00  INFO 12596 --- [           main] a.v.s.fieldcycle.FieldCycleApplication   : Started FieldCycleApplication in 0.704 seconds (process running for 1.008)\nSTARTED: charged order-7\n\n# constructor cycle with @Lazy on PaymentService's constructor parameter (exit code 0)\n2026-12-12T11:27:44.793+02:00  INFO 18660 --- [           main] a.v.s.lazycycle.LazyCycleApplication     : Started LazyCycleApplication in 0.748 seconds (process running for 1.044)\nSTARTED: injected OrderService is a academy.verification.startup.lazycycle.OrderService$$SpringCGLIB$$0\nSTARTED: charged order-7",
            },
            state:
              'allow-circular-references: constructor cycle still fails. Field injection plus the flag: starts. @Lazy: starts, with a CGLIB proxy in place of OrderService.',
          },
          {
            text: 'Why is neither "it starts now" result a fix, and what change removes the cycle?',
            why: 'The design problem is that payment code calls back into order code; the fix belongs there.',
            learnerCompletes: true,
            state:
              'Both leave the cycle in place. Allowing circular references injects a bean that is not fully initialized into the other (the case the Spring Framework reference calls chicken-and-egg), so any use of it during initialization sees a half-built object; @Lazy injects a proxy that resolves the target on first call, so wiring errors surface at run time. Both also hide the next cycle someone adds. Remove the dependency instead: `PaymentService.charge` returns a result and `OrderService` marks the order paid itself, or `PaymentService` publishes a `PaymentCompleted` event that an order-status component handles. Then the graph is OrderService → PaymentService only.',
          },
        ],
        result:
          'The report pinpoints the cycle; the cause is a responsibility split between two classes that call each other. Moving the "mark paid" step to the caller (or behind an event) removes the cycle, the default `allow-circular-references=false` stays, and the application starts without `@Lazy`.',
        incorrectApproach: {
          approach:
            'Follow the last sentence of the Action: set `spring.main.allow-circular-references=true`, and when the constructor cycle still fails, switch both classes to field injection or add `@Lazy`.',
          whyItFails:
            'The Action itself calls the flag a last resort. The flag does nothing for constructor cycles (observed), and making it work by moving to field injection gives up immutable, testable constructors to keep a cycle. `@Lazy` defers resolution to the first call. In every variant the cycle remains and the next change can turn it into a run-time failure.',
        },
      },
      {
        id: 'worked-missing-and-binding',
        type: 'worked-example',
        title: 'Worked example: a bean that was switched off, and a duration that does not parse',
        problem:
          'A checkout application fails to start in a new environment. First run: a missing `TaxRateClient`. After that is fixed: a property error. Read both outputs (trimmed from observed: Spring Boot 4.2.0, JDK 21.0.5).',
        assumptions: [
          'The only `TaxRateClient` implementation is `HttpTaxRateClient`, annotated `@Component` and `@ConditionalOnProperty(name = "tax.client.enabled", havingValue = "true")`.',
          '`CheckoutProperties` is a `@ConfigurationProperties("checkout")` record with a `Duration paymentTimeout`.',
        ],
        steps: [
          {
            text: 'Read the missing-bean report and its cause chain (trimmed from observed; `cause:` lines printed by the `main` method of the demo).',
            why: 'It says which constructor parameter needs which type; it does not say that an implementation exists and was excluded.',
            code: {
              language: 'plaintext',
              code: "2026-12-12T11:27:48.223+02:00  WARN 12380 --- [           main] s.c.a.AnnotationConfigApplicationContext : Exception encountered during context initialization - cancelling refresh attempt: org.springframework.beans.factory.UnsatisfiedDependencyException: Error creating bean with name 'checkoutService' defined in file [<project>\\target\\classes\\academy\\verification\\startup\\missing\\CheckoutService.class]: Unsatisfied dependency expressed through constructor parameter 0: No qualifying bean of type 'academy.verification.startup.missing.TaxRateClient' available: expected at least 1 bean which qualifies as autowire candidate. Dependency annotations: {}\n\n***************************\nAPPLICATION FAILED TO START\n***************************\n\nDescription:\n\nParameter 0 of constructor in academy.verification.startup.missing.CheckoutService required a bean of type 'academy.verification.startup.missing.TaxRateClient' that could not be found.\n\n\nAction:\n\nConsider defining a bean of type 'academy.verification.startup.missing.TaxRateClient' in your configuration.\n\ncause: org.springframework.beans.factory.UnsatisfiedDependencyException\ncause: org.springframework.beans.factory.NoSuchBeanDefinitionException",
            },
          },
          {
            text: 'Rerun with `--debug` and search the condition evaluation report for the implementation (excerpt, observed).',
            why: 'The negative matches explain why the candidate was skipped: the property is not set in this environment.',
            code: {
              language: 'plaintext',
              code: "   HttpTaxRateClient:\n      Did not match:\n         - @ConditionalOnProperty (tax.client.enabled=true) did not find property 'tax.client.enabled' (OnPropertyCondition)",
            },
            state: 'Cause: tax.client.enabled is not set here, so HttpTaxRateClient was never registered.',
          },
          {
            text: 'Read the binding report (observed failure block). What is wrong with the value and how do you correct it?',
            why: 'A binding report gives the property, the value, its origin and the reason; the fix is in the configuration source it names.',
            learnerCompletes: true,
            code: {
              language: 'plaintext',
              code: '***************************\nAPPLICATION FAILED TO START\n***************************\n\nDescription:\n\nFailed to bind properties under \'checkout.payment-timeout\' to java.time.Duration:\n\n    Property: checkout.payment-timeout\n    Value: "30sec"\n    Origin: "checkout.payment-timeout" from property source "commandLineArgs"\n    Reason: failed to convert java.lang.String to java.time.Duration (caused by java.lang.IllegalArgumentException: \'30sec\' is not a valid duration)\n\nAction:\n\nUpdate your application\'s configuration',
            },
            state:
              '`30sec` is not a Spring Boot duration: use `30s` (or `PT30S`, or `30000` for milliseconds). The origin says it came from the command line, so fix it there; the Spring Boot reference lists the units ns, us, ms, s, m, h and d.',
          },
        ],
        result:
          'The missing bean is a configuration decision, not a wiring bug: set `tax.client.enabled=true` in the environment where the real client is wanted, and decide what should happen where it is off (a fallback `TaxRateClient` bean, or making `CheckoutService` conditional too). The binding error is fixed at its origin. Each report contained the location of its fix.',
        incorrectApproach: {
          approach:
            'Make the start-up error go away: put `@Lazy` on the `TaxRateClient` constructor parameter, and change `paymentTimeout` to a `String` parsed in code.',
          whyItFails:
            'With `@Lazy` the application starts with a proxy that has no target, and the first checkout fails with an exception at run time instead of at deployment. Parsing a String by hand moves the conversion error to the first request too. Both turn a failed rollout into a production incident.',
        },
      },
      {
        id: 'apply-cycle',
        type: 'application',
        title: 'Application: choosing the fix for a cycle',
        item: { kind: 'question', id: 'spring-container-050' },
      },
      {
        id: 'apply-missing',
        type: 'application',
        title: 'Application: a bean that cannot be found',
        item: { kind: 'question', id: 'spring-container-051' },
      },
      {
        id: 'remember',
        type: 'summary',
        title: 'What to remember',
        points: [
          'Start-up failures are early failures: the pod never takes traffic. Read APPLICATION FAILED TO START first, then the code it names.',
          'A dependency cycle is a design problem. Break it by moving responsibility, returning a result or publishing an event.',
          'spring.main.allow-circular-references=true does nothing for constructor cycles and, for field cycles, injects a half-initialized bean; @Lazy injects a proxy and moves errors to the first call. Neither removes the cycle.',
          'A missing bean may be a conditional bean that was switched off: --debug shows the negative match and its reason.',
          'A binding failure names the property, the value, its origin and the reason; fix it at that origin.',
        ],
      },
    ],
    completion: { attempt: ['quick-check', 'apply-cycle', 'apply-missing'] },
    resources: [{ kind: 'lesson', id: 'programming-object-oriented-design' }],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-12',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations:
        'Checked by an independent model against the JDK 21 jstack, jcmd and Thread.State docs, the Spring Boot reference and Framework docs, Kleppmann (2016) and the Chubby paper; exhibits matched line by line to the recorded JDK 21.0.5 and Spring Boot 4.2.0 output. Findings applied and re-reviewed. No human expert review.',
      fingerprint: 'f7c7aa6d0365bcc3',
    },
  },
])
