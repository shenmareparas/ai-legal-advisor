package legal;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.google.auth.oauth2.GoogleCredentials;
import com.google.cloud.firestore.*;
import com.google.firebase.FirebaseApp;
import com.google.firebase.FirebaseOptions;
import com.google.firebase.auth.FirebaseAuth;
import com.google.firebase.auth.FirebaseAuthException;
import com.google.firebase.cloud.FirestoreClient;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ResponseStatusException;

import java.time.*;
import java.util.*;
import java.util.concurrent.TimeUnit;

@Component
class Operations {
    record Settings(boolean gemini, boolean ollama, boolean feedback, int monthlyCalls,
                    Double inputRate, Double outputRate, Double budget, Double cloudSpend,
                    String spendMonth, int revision) {
        static Settings defaults() {return new Settings(true,true,true,0,null,null,null,null,"",0);}
        boolean valid() {
            if (monthlyCalls < 0 || monthlyCalls > 10000000 || revision < 0) return false;
            for (Double value : new Double[]{inputRate, outputRate, budget, cloudSpend}) {
                if (value != null && (!Double.isFinite(value) || value < 0 || value > 1000000000)) return false;
            }
            return cloudSpend == null || month().equals(spendMonth);
        }
    }

    private final String project;
    private final ObjectMapper mapper;
    private FirebaseApp app;
    private volatile Settings cached;
    private volatile long expires;
    private final java.util.concurrent.atomic.AtomicLong failedWrites = new java.util.concurrent.atomic.AtomicLong();

    Operations(@Value("${ADVISOR_FIREBASE_PROJECT:}") String project, ObjectMapper mapper) {
        this.project = project;
        this.mapper = mapper;
    }

    boolean enabled() {return !project.isBlank();}
    static String month() {return YearMonth.now(ZoneOffset.UTC).toString();}

    private synchronized FirebaseApp app() {
        if (!enabled()) throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE);
        if (app == null) {
            try {
                app = FirebaseApp.initializeApp(FirebaseOptions.builder().setProjectId(project)
                    .setCredentials(GoogleCredentials.getApplicationDefault()).build(), "advisor-operations");
            } catch (java.io.IOException e) {throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE);}
        }
        return app;
    }

    Firestore db() {return FirestoreClient.getFirestore(app());}

    static void requireAdmin(Map<String,Object> claims) {
        if (!Boolean.TRUE.equals(claims.get("admin"))) throw new ResponseStatusException(HttpStatus.FORBIDDEN);
    }

    String authenticate(String header, boolean admin) {
        if (header == null || !header.startsWith("Bearer ") || header.length() <= 7)
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED);
        try {
            var token = FirebaseAuth.getInstance(app()).verifyIdToken(header.substring(7), true);
            if (admin) requireAdmin(token.getClaims());
            return token.getUid();
        } catch (FirebaseAuthException | IllegalArgumentException e) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED);
        }
    }

    Settings settings() throws Exception {
        if (!enabled()) return Settings.defaults();
        if (cached == null || System.nanoTime() >= expires) {
            var row = db().document("advisorOps/settings").get().get(5,TimeUnit.SECONDS);
            cached = row.exists() ? mapper.convertValue(row.getData(),Settings.class) : Settings.defaults();
            expires = System.nanoTime()+TimeUnit.SECONDS.toNanos(20);
        }
        return cached;
    }

    void saveSettings(Settings value) throws Exception {
        if (!value.valid()) throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        Map<String,Object> fields = mapper.convertValue(value, new com.fasterxml.jackson.core.type.TypeReference<>() {});
        fields.put("revision",value.revision()+1);
        replace(db().document("advisorOps/settings"),fields,value.revision());
        cached = null;
    }

    void replace(DocumentReference ref, Map<String,Object> data, int expected) throws Exception {
        boolean saved = db().runTransaction(tx -> {
            var old = tx.get(ref).get();
            if (old.exists() ? !Objects.equals(old.getLong("revision"), (long)expected) : expected != 0) return false;
            tx.set(ref,data);
            return true;
        }).get(10,TimeUnit.SECONDS);
        if (!saved) throw new ResponseStatusException(HttpStatus.CONFLICT);
    }

    private DocumentReference counters() {return db().document("advisorUsage/"+month());}
    Map<String,Object> usage() throws Exception {
        var data = counters().get().get(5,TimeUnit.SECONDS).getData();
        return data == null ? Map.of() : data;
    }

    // Reserve before calling the paid provider, across all running API instances.
    boolean reserveGemini() throws Exception {
        if (!enabled()) return true;
        var usage = counters();
        return db().runTransaction(tx -> {
            var config = tx.get(db().document("advisorOps/settings")).get();
            var settings = config.exists() ? mapper.convertValue(config.getData(), Settings.class) : Settings.defaults();
            if (!settings.gemini()) return false;
            if (settings.monthlyCalls() > 0) {
                var count = tx.get(usage).get().getLong("geminiCalls");
                if (count != null && count >= settings.monthlyCalls()) return false;
            }
            tx.set(usage, Map.of("geminiCalls",FieldValue.increment(1)),SetOptions.merge());
            return true;
        }).get(8,TimeUnit.SECONDS);
    }

    long failedWrites() {return failedWrites.get();}
    void record(Map<String,Long> values) {
        if (!enabled()) return;
        try {
            Map<String,Object> updates = new HashMap<>();
            values.forEach((name,delta)->updates.put(name,FieldValue.increment(delta)));
            counters().set(updates,SetOptions.merge()).get(3,TimeUnit.SECONDS);
        } catch (Exception ignored) {failedWrites.incrementAndGet();}
    }
}
