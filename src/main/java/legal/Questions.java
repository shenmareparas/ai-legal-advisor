package legal;

import org.springframework.web.bind.annotation.*;
import java.util.List;
import java.util.Locale;
import java.util.regex.Pattern;

@RestController
@RequestMapping("/api/v1")
class Questions {
    record Request(String mode, String jurisdiction, String text, List<String> recentTurns, String documentText) {}
    record Reply(String status, String message, List<Catalog.Source> sources) {}

    private final Catalog catalog;
    private final Vertex vertex;

    Questions(Catalog catalog, Vertex vertex) {
        this.catalog = catalog;
        this.vertex = vertex;
    }

    @GetMapping("/health")
    String health() {
        return "UP";
    }

    @PostMapping("/questions")
    Reply answer(@RequestBody Request request) {
        if (request.documentText() != null && request.documentText().length() > 12000) {
            return message("needs_clarification", "Please shorten the document text.");
        }
        if (request.text() == null || request.text().isBlank() || request.text().length() > 3000
                || request.recentTurns() != null && (request.recentTurns().size() > 4
                || request.recentTurns().stream().anyMatch(turn -> turn == null || turn.length() > 3000))) {
            return message("needs_clarification", "Enter a question of up to 3,000 characters.");
        }
        if (!"US-CA".equals(request.jurisdiction()) && !"IN-MH".equals(request.jurisdiction())) {
            return message("needs_clarification", "Choose California or Maharashtra to confirm which law to search.");
        }
        String current = request.text() + " " + (request.documentText() == null ? "" : request.documentText());
        String query = String.join(" ", request.recentTurns() == null ? List.of() : request.recentTurns())
                + " " + current;
        if (matches(query, "evict|eviction|hearing|summons|court notice")) {
            String help = "US-CA".equals(request.jurisdiction())
                ? "https://selfhelp.courts.ca.gov/" : "https://nalsa.gov.in/";
            return new Reply("unsupported", "If you received a notice or have a hearing, contact local legal help promptly.",
                List.of(new Catalog.Source("help", request.jurisdiction(), "help", "Official legal help", help, "", "", null)));
        }
        String topic = topic(request.mode(), request.text());
        if (topic == null) topic = topic(request.mode(), current);
        if (topic == null) topic = topic(request.mode(), query);
        if (topic == null) return message("needs_clarification", "Is your question about a deposit, a repair, or a contract?");
        try {
            var sources = catalog.find(request.jurisdiction(), topic, current);
            if (sources.isEmpty()) return message("unsupported", "The catalog has no sources covering that topic in this jurisdiction.");
            return vertex.explain(request, sources);
        } catch (InterruptedException failure) {
            Thread.currentThread().interrupt();
            return message("temporarily_unavailable", "The request was interrupted. Please try again.");
        } catch (Exception failure) {
            return message("temporarily_unavailable", "The legal source or explanation service is temporarily unavailable.");
        }
    }

    private static String topic(String mode, String query) {
        if ("contract".equals(mode) || matches(query, "contract|clause|agreement")) return "contract";
        if (matches(query, "deposit|deduction|refund")) return "deposit";
        if (matches(query, "repair|heating|heat|mold|water|plumbing|maintenance")) return "repair";
        return null;
    }

    private static boolean matches(String query, String terms) {
        return Pattern.compile("\\b(?:" + terms + ")s?\\b").matcher(query.toLowerCase(Locale.ROOT)).find();
    }

    private static Reply message(String status, String text) {
        return new Reply(status, text, List.of());
    }
}
