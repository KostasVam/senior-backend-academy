package academy.verification.pc;

import jakarta.persistence.EntityManager;
import jakarta.persistence.EntityManagerFactory;
import jakarta.persistence.FlushModeType;
import jakarta.persistence.PersistenceConfiguration;
import java.util.List;
import org.hibernate.Hibernate;
import org.hibernate.Session;
import org.hibernate.Version;

/**
 * Eight short scenarios that show what the persistence context does, printed with the SQL
 * Hibernate sends at each point. Every scenario uses fresh EntityManagers, so its output does
 * not depend on the cache of an earlier one.
 */
public class PersistenceContextDemo {

    private static EntityManagerFactory emf;

    public static void main(String[] args) {
        emf = new PersistenceConfiguration("persistence-context-demo")
                .managedClass(Customer.class)
                .managedClass(PurchaseOrder.class)
                .managedClass(OrderLine.class)
                .property(PersistenceConfiguration.JDBC_URL, "jdbc:h2:mem:pc;DB_CLOSE_DELAY=-1")
                .property(PersistenceConfiguration.JDBC_USER, "sa")
                .property(PersistenceConfiguration.JDBC_PASSWORD, "")
                .property(PersistenceConfiguration.SCHEMAGEN_DATABASE_ACTION, "create")
                .property("hibernate.session_factory.statement_inspector", SqlLog.class.getName())
                .createEntityManagerFactory();
        System.out.println("Hibernate ORM " + Version.getVersionString() + ", Java " + System.getProperty("java.version")
                + ", H2 " + org.h2.engine.Constants.FULL_VERSION);

        long customerId = persist();
        identity(customerId);
        dirtyChecking(customerId);
        flushVersusCommit(customerId);
        merge(customerId);
        long orderId = cascade(customerId);
        lazyLoading(orderId);
        growth();
        emf.close();
    }

    static long persist() {
        section("1. persist: new -> managed, and the INSERT waits for the flush");
        EntityManager em = emf.createEntityManager();
        em.getTransaction().begin();
        Customer ana = new Customer("Ana");
        say("new Customer(\"Ana\"): contains=" + em.contains(ana) + ", id=" + ana.getId());
        em.persist(ana);
        say("after persist(): contains=" + em.contains(ana) + ", id=" + ana.getId() + " (only the sequence was called)");
        say("calling flush()");
        em.flush();
        say("calling commit()");
        em.getTransaction().commit();
        em.close();
        say("after close(): the instance is detached; " + SqlLog.summary());
        return ana.getId();
    }

    static void identity(long id) {
        section("2. identity: one instance per id in one persistence context");
        EntityManager em = emf.createEntityManager();
        em.getTransaction().begin();
        Customer a = em.find(Customer.class, id);
        Customer b = em.find(Customer.class, id);
        say("find() twice: a == b is " + (a == b));
        Customer c = em.createQuery("select c from Customer c where c.id = :id", Customer.class).setParameter("id", id).getSingleResult();
        say("JPQL query for the same id ran SQL, and returned the managed instance: c == a is " + (c == a));
        em.getTransaction().commit();
        em.close();
        EntityManager other = emf.createEntityManager();
        Customer d = other.find(Customer.class, id);
        say("find() in another EntityManager: d == a is " + (d == a));
        other.close();
        say(SqlLog.summary());
    }

    static void dirtyChecking(long id) {
        section("3. dirty checking: a changed managed entity is updated at flush, without save()");
        EntityManager em = emf.createEntityManager();
        em.getTransaction().begin();
        Customer c = em.find(Customer.class, id);
        c.setName("Ana Smith");
        say("setName(\"Ana Smith\") called; no persist(), merge() or save(); calling commit()");
        em.getTransaction().commit();
        em.close();
        say(SqlLog.summary());

        SqlLog.reset();
        em = emf.createEntityManager();
        em.getTransaction().begin();
        c = em.find(Customer.class, id);
        c.setName("Ana Smith");
        say("setName() with the value it already has; calling commit()");
        em.getTransaction().commit();
        em.close();
        say("no UPDATE: the snapshot comparison found no change; " + SqlLog.summary());
    }

    static void flushVersusCommit(long id) {
        section("4. flush is not commit: an automatic flush before a query, then a rollback");
        EntityManager em = emf.createEntityManager();
        em.getTransaction().begin();
        Customer c = em.find(Customer.class, id);
        c.setName("Temporary");
        say("setName(\"Temporary\"); running a JPQL count on Customer (flush mode AUTO)");
        Long seen = em.createQuery("select count(c) from Customer c where c.name = 'Temporary'", Long.class).getSingleResult();
        say("the query saw the change: count=" + seen + "; calling rollback()");
        em.getTransaction().rollback();
        em.close();
        EntityManager check = emf.createEntityManager();
        say("name read in a new EntityManager: " + check.find(Customer.class, id).getName());
        check.close();
        say(SqlLog.summary());

        SqlLog.reset();
        em = emf.createEntityManager();
        em.setFlushMode(FlushModeType.COMMIT);
        em.getTransaction().begin();
        c = em.find(Customer.class, id);
        c.setName("Temporary");
        say("same change with FlushModeType.COMMIT; running the same count");
        seen = em.createQuery("select count(c) from Customer c where c.name = 'Temporary'", Long.class).getSingleResult();
        say("the query did not see it: count=" + seen + "; calling rollback()");
        em.getTransaction().rollback();
        em.close();
        say(SqlLog.summary());
    }

    static void merge(long id) {
        section("5. merge copies a detached instance onto a managed one and returns that one");
        EntityManager first = emf.createEntityManager();
        Customer detached = first.find(Customer.class, id);
        first.close();
        detached.setName("Ana Detached");
        say("loaded, EntityManager closed, then setName(\"Ana Detached\") on the detached instance");
        EntityManager em = emf.createEntityManager();
        em.getTransaction().begin();
        say("calling merge(detached)");
        Customer managed = em.merge(detached);
        say("merge returned the same object: " + (managed == detached) + "; contains(detached)=" + em.contains(detached)
                + ", contains(returned)=" + em.contains(managed) + ", returned name=" + managed.getName());
        detached.setName("Edited after merge");
        say("setName(\"Edited after merge\") on the detached instance; calling commit()");
        em.getTransaction().commit();
        em.close();
        EntityManager check = emf.createEntityManager();
        say("name in the database: " + check.find(Customer.class, id).getName());
        check.close();
        say(SqlLog.summary());

        SqlLog.reset();
        em = emf.createEntityManager();
        em.getTransaction().begin();
        Customer bob = new Customer("Bob");
        Customer bobManaged = em.merge(bob);
        em.getTransaction().commit();
        em.close();
        say("merge(new Customer(\"Bob\")): argument id=" + bob.getId() + ", returned id=" + bobManaged.getId() + "; " + SqlLog.summary());
    }

    static long cascade(long customerId) {
        section("6. cascade and orphanRemoval: lines follow the order; the customer does not");
        EntityManager em = emf.createEntityManager();
        em.getTransaction().begin();
        Customer ref = em.getReference(Customer.class, customerId);
        say("getReference(Customer): no SELECT; initialized=" + Hibernate.isInitialized(ref));
        PurchaseOrder order = new PurchaseOrder("PO-1", ref);
        order.addLine("A-1", 2);
        order.addLine("B-7", 1);
        order.addLine("C-3", 5);
        em.persist(order);
        say("persist(order with 3 lines) called once; calling commit()");
        em.getTransaction().commit();
        em.close();
        say(SqlLog.summary());

        SqlLog.reset();
        em = emf.createEntityManager();
        em.getTransaction().begin();
        PurchaseOrder loaded = em.find(PurchaseOrder.class, order.getId());
        loaded.getLines().remove(0);
        say("removed the first line from the collection; calling commit()");
        em.getTransaction().commit();
        em.close();
        say("orphanRemoval deleted the row; " + SqlLog.summary());

        SqlLog.quiet = true;
        em = emf.createEntityManager();
        em.getTransaction().begin();
        PurchaseOrder current = em.find(PurchaseOrder.class, order.getId());
        current.addLine("E-4", 1);
        em.getTransaction().commit();
        em.close();
        say("(added a line again, so the order has 3; SQL not shown)");
        em = emf.createEntityManager();
        PurchaseOrder detachedGraph = em.find(PurchaseOrder.class, order.getId());
        detachedGraph.getLines().size();
        em.close();
        SqlLog.quiet = false;
        SqlLog.reset();
        detachedGraph.getLines().remove(0);
        say("detached order with " + detachedGraph.getLines().size() + " of its 3 lines (one dropped while detached); calling merge(order)");
        em = emf.createEntityManager();
        em.getTransaction().begin();
        em.merge(detachedGraph);
        em.getTransaction().commit();
        em.close();
        EntityManager countLines = emf.createEntityManager();
        say("lines in the database after merge and commit: "
                + countLines.createQuery("select count(l) from OrderLine l where l.order.id = :id", Long.class).setParameter("id", order.getId()).getSingleResult()
                + "; " + SqlLog.summary());
        countLines.close();

        SqlLog.reset();
        em = emf.createEntityManager();
        em.getTransaction().begin();
        PurchaseOrder bad = new PurchaseOrder("PO-2", new Customer("Never saved"));
        say("persist(order whose customer is new and not persisted; no cascade on customer), then commit()");
        try {
            em.persist(bad);
            say("persist() returned; calling commit()");
            em.getTransaction().commit();
            say("committed (unexpected)");
        } catch (RuntimeException e) {
            say("failed; rollback-only=" + em.getTransaction().getRollbackOnly() + "; exception chain:");
            for (Throwable t = e; t != null; t = t.getCause()) {
                say("  " + t.getClass().getName() + ": " + t.getMessage());
            }
            if (em.getTransaction().isActive()) {
                em.getTransaction().rollback();
            }
        }
        em.close();
        say(SqlLog.summary());
        return order.getId();
    }

    static void lazyLoading(long orderId) {
        section("7. lazy loading: proxies and collections load on first access, only while the context is open");
        EntityManager em = emf.createEntityManager();
        em.getTransaction().begin();
        PurchaseOrder order = em.find(PurchaseOrder.class, orderId);
        say("find(order): customer is " + order.getCustomer().getClass().getSimpleName() + ", initialized="
                + Hibernate.isInitialized(order.getCustomer()) + "; lines initialized=" + Hibernate.isInitialized(order.getLines()));
        say("lines.size() = " + order.getLines().size());
        say("customer.getName() = " + order.getCustomer().getName());
        em.getTransaction().commit();
        em.close();
        say(SqlLog.summary());

        SqlLog.reset();
        em = emf.createEntityManager();
        PurchaseOrder detached = em.find(PurchaseOrder.class, orderId);
        em.close();
        say("loaded again, EntityManager closed; calling lines.size()");
        try {
            say("size = " + detached.getLines().size());
        } catch (RuntimeException e) {
            say(e.getClass().getName() + ": " + e.getMessage());
        }
        say(SqlLog.summary());
    }

    static void growth() {
        section("8. growth: every loaded entity stays in the context until clear() or close()");
        SqlLog.quiet = true;
        EntityManager em = emf.createEntityManager();
        em.getTransaction().begin();
        for (int i = 0; i < 2000; i++) {
            em.persist(new Customer("Bulk " + i));
        }
        say("persist() of 2000 customers before commit: entities in context = " + entities(em));
        em.getTransaction().commit();
        em.close();
        say("statements: " + SqlLog.summary());

        SqlLog.reset();
        em = emf.createEntityManager();
        em.getTransaction().begin();
        List<Customer> all = em.createQuery("select c from Customer c order by c.id", Customer.class).getResultList();
        say("one query loaded " + all.size() + " customers: entities in context = " + entities(em));
        Customer first = all.get(0);
        first.setName("Changed, then cleared");
        em.clear();
        say("setName() on one of them, then clear(): entities in context = " + entities(em) + ", contains(it)=" + em.contains(first));
        em.getTransaction().commit();
        em.close();
        EntityManager check = emf.createEntityManager();
        say("commit() after clear(): name in the database = " + check.find(Customer.class, first.getId()).getName()
                + " (the unflushed change was discarded)");
        check.close();
        say("statements: " + SqlLog.summary());
        SqlLog.quiet = false;
    }

    private static int entities(EntityManager em) {
        return em.unwrap(Session.class).getStatistics().getEntityCount();
    }

    private static void section(String title) {
        SqlLog.reset();
        System.out.println();
        System.out.println("== " + title);
    }

    private static void say(String text) {
        System.out.println("  " + text);
    }
}
