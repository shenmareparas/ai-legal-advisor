package legal;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.google.auth.oauth2.GoogleCredentials;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.io.*;
import java.net.URI;
import java.net.http.*;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.*;
import java.util.concurrent.*;
import java.util.function.Consumer;

@Component
class Models {
    record Options(boolean localEnabled, boolean connected, List<String> models, String gemini) {}
    private static final String LOCAL = "http://127.0.0.1:11434/api/";
    private final ObjectMapper mapper;
    private final HttpClient client = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(4)).build();
    private final boolean local;
    private final String project = System.getenv("GOOGLE_CLOUD_PROJECT");
    private final String region = System.getenv().getOrDefault("VERTEX_REGION", "us-central1");
    private final String model = System.getenv("VERTEX_MODEL");
    private final Semaphore slots = new Semaphore(2);
    @org.springframework.beans.factory.annotation.Autowired
    private Operations ops;

    Models(ObjectMapper mapper, @Value("${advisor.ollama:false}") boolean enabled) {
        this.mapper = mapper;
        local = enabled && System.getenv("K_SERVICE") == null;
    }

    private String gemini() {
        return project != null && !project.isBlank() && model != null && model.matches("gemini-[a-zA-Z0-9.-]+")
            && region.matches("[a-z0-9-]+") ? model : null;
    }

    Options options() throws Exception {
        var config = ops == null ? Operations.Settings.defaults() : ops.settings();
        String available = config.gemini() ? gemini() : null;
        boolean enabled = local && config.ollama();
        if (enabled) {
            try {
                var request = HttpRequest.newBuilder(URI.create(LOCAL + "tags")).timeout(Duration.ofSeconds(3)).build();
                var response = client.send(request, HttpResponse.BodyHandlers.ofString());
                if (response.statusCode() == 200) {
                    var names = new ArrayList<String>();
                    for (var item : mapper.readTree(response.body()).path("models")) {
                        String name = item.path("name").asText("");
                        if (!name.isBlank() && !name.contains("cloud") && !item.hasNonNull("remote_host"))
                            names.add(name);
                    }
                    return new Options(true, true, names, available);
                }
            } catch (InterruptedException interrupted) {
                Thread.currentThread().interrupt();
            } catch (IOException unavailable) {
                // A stopped Ollama daemon should not disable catalog search.
            }
        }
        return new Options(enabled, false, List.of(), available);
    }

    Questions.Reply explain(Questions.Request request, List<Catalog.Source> sources,
                            String provider, String selected, Consumer<String> publish) throws Exception {
        if ("catalog".equals(provider)) return new Questions.Reply("sources",
            "Open the official sources to check what applies.", sources);
        boolean ollama = "ollama".equals(provider);
        boolean available = ollama
            ? local && selected != null && options().models().contains(selected)
            : "gemini".equals(provider) && selected != null && selected.equals(gemini());
        if (!available) {
            return new Questions.Reply("unavailable", "Reconnect the selected model or switch to catalog search.", sources);
        }
        if (!slots.tryAcquire()) return new Questions.Reply("unavailable", "Models are busy. Try again shortly.", sources);
        try {
            var evidence = new Evidence(mapper, sources, publish);
            String data = mapper.writeValueAsString(Map.of("question", request, "sources", evidence.sources()));
            var http = ollama ? localRequest(selected, evidence.instructions(), data)
                : vertexRequest(evidence.instructions(), data);
            if (ops != null && !ollama && !ops.reserveGemini())
                return new Questions.Reply("unavailable","Gemini is disabled or its monthly request limit has been reached.",sources);
            if (ops != null && ollama) ops.record(Map.of("ollamaCalls",1L));
            var response = client.send(http, HttpResponse.BodyHandlers.ofInputStream());
            try (var stream = response.body()) {
                if (response.statusCode() != 200) throw new IOException("Model unavailable");
                var timeout = CompletableFuture.runAsync(() -> {
                    try { stream.close(); } catch (IOException ignored) {}
                }, CompletableFuture.delayedExecutor(120, TimeUnit.SECONDS));
                try {
                    return read(new BufferedReader(new InputStreamReader(stream, StandardCharsets.UTF_8)), ollama, evidence);
                } finally { timeout.cancel(false); }
            }
        } finally { slots.release(); }
    }

    Questions.Reply read(BufferedReader reader, boolean ollama, Evidence evidence) throws IOException {
        String line;
        long input = 0, output = 0;
        while ((line = reader.readLine()) != null) {
            if (line.isBlank() || !ollama && !line.startsWith("data:")) continue;
            var packet = mapper.readTree(ollama ? line : line.substring(5).strip());
            if (packet.has("error")) throw new IOException("Generation error");
            if (ollama) {
                evidence.accept(packet.at("/message/content").asText(""));
                if (packet.path("done").asBoolean()) {
                    if (ops != null) ops.record(Map.of("ollamaInput",packet.path("prompt_eval_count").asLong(),
                        "ollamaOutput",packet.path("eval_count").asLong()));
                    if ("length".equals(packet.path("done_reason").asText())) break;
                    return evidence.finish();
                }
            } else {
                if (packet.has("usageMetadata")) {
                    var usage = packet.path("usageMetadata");
                    input = usage.path("promptTokenCount").asLong(input);
                    output = usage.path("candidatesTokenCount").asLong()+usage.path("thoughtsTokenCount").asLong();
                }
                var candidate = packet.at("/candidates/0");
                for (var part : candidate.at("/content/parts")) {
                    if (!part.path("thought").asBoolean()) evidence.accept(part.path("text").asText(""));
                }
                if (candidate.has("finishReason") && ops != null)
                    ops.record(Map.of("geminiInput",input,"geminiOutput",output));
                if ("STOP".equals(candidate.path("finishReason").asText())) return evidence.finish();
            }
        }
        throw new IOException("Incomplete model stream");
    }

    private HttpRequest localRequest(String selected, String instructions, String data) throws IOException {
        return post(URI.create(LOCAL + "chat"), Map.of("model", selected, "stream", true,
            "options", Map.of("temperature", 0, "num_predict", 2048),
            "messages", List.of(Map.of("role", "system", "content", instructions),
                                Map.of("role", "user", "content", data)))).build();
    }

    private HttpRequest vertexRequest(String instructions, String data) throws IOException {
        String prefix = "global".equals(region) ? "" : region + "-";
        URI uri = URI.create("https://" + prefix + "aiplatform.googleapis.com/v1/projects/" + project
            + "/locations/" + region + "/publishers/google/models/" + model + ":streamGenerateContent?alt=sse");
        var credentials = GoogleCredentials.getApplicationDefault()
            .createScoped("https://www.googleapis.com/auth/cloud-platform");
        credentials.refreshIfExpired();
        return post(uri, Map.of(
            "systemInstruction", Map.of("parts", List.of(Map.of("text", instructions))),
            "contents", List.of(Map.of("role", "user", "parts", List.of(Map.of("text", data)))),
            "generationConfig", Map.of("temperature", 0, "maxOutputTokens", 2048)))
            .header("Authorization", "Bearer " + credentials.getAccessToken().getTokenValue()).build();
    }

    private HttpRequest.Builder post(URI uri, Object body) throws IOException {
        return HttpRequest.newBuilder(uri).timeout(Duration.ofSeconds(90))
            .header("Content-Type", "application/json")
            .POST(HttpRequest.BodyPublishers.ofString(mapper.writeValueAsString(body)));
    }
}
