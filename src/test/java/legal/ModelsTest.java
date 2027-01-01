package legal;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import java.io.*;
import java.util.*;
import static org.junit.jupiter.api.Assertions.*;

class ModelsTest {
    private final ObjectMapper mapper = new ObjectMapper();
    private final Models models = new Models(mapper, false);
    private final Catalog.Source source = new Catalog.Source("a", "US-CA", "deposit", "Sample",
        "https://example.org/test", "This is a fictional example for testing.", "", "2024-01-01");
    private final List<String> output = new ArrayList<>();
    private final String claim = """
        {"sourceId":"a","quote":"a fictional example","text":"Example only."}
        """;

    @Test void verifiesBeforeStreaming() {
        var evidence = new Evidence(mapper, List.of(source), output::add);
        evidence.accept(claim.replace("\"a\"", "\"unknown\""));
        evidence.accept(claim.replace("fictional", "fabricated"));
        evidence.accept(claim.replace("only.", "only. [999]"));
        evidence.accept(claim.substring(0, 10));
        assertTrue(output.isEmpty());
        evidence.accept(claim.substring(10));
        assertEquals(1, output.size());
        var reply = evidence.finish();
        assertEquals("answered", reply.status());
        assertTrue(reply.message().contains("Example only. [1]"));
        assertEquals(List.of(source), reply.sources());
    }

    @Test void draftsCanOnlyReturnCatalogTitles() {
        var draft = new Catalog.Source("a","US-CA","deposit","Pending review",
            source.url(), source.excerpt(), "", null);
        var evidence = new Evidence(mapper, List.of(draft), output::add);
        evidence.accept(claim);
        var reply = evidence.finish();
        assertEquals("sources", reply.status());
        assertTrue(reply.message().contains("Pending review"));
        assertFalse(reply.message().contains("Example only."));
        assertEquals(List.of(source), new Evidence(mapper, List.of(draft,source), output::add).sources());
    }

    @Test void handlesOllamaAndGeminiPacketsWithoutCallingModels() throws Exception {
        var encoded = mapper.writeValueAsString(claim);
        var local = "{\"message\":{\"content\":" + encoded + "},\"done\":true}";
        var cloud = "data: {\"candidates\":[{\"content\":{\"parts\":[{\"text\":" + encoded
            + "}]},\"finishReason\":\"STOP\"}]}\n\n";
        for (var packet : List.of(local, cloud)) {
            var reader = new BufferedReader(new StringReader(packet));
            var result = models.read(reader, packet.equals(local), new Evidence(mapper, List.of(source), output::add));
            assertEquals("answered", result.status());
        }
        assertThrows(IOException.class, () -> models.read(new BufferedReader(new StringReader("{}")), true,
            new Evidence(mapper, List.of(source), output::add)));
    }

    @Test void localDisabledByDefault() throws Exception {
        assertFalse(models.options().localEnabled());
        var reply = models.explain(null, List.of(source), "ollama", "anything", output::add);
        assertEquals("unavailable", reply.status());
    }

    @Test void apiStreamsProgressThenFallbackWhenOllamaDisabled() throws Exception {
        var api = org.springframework.test.web.servlet.setup.MockMvcBuilders
            .standaloneSetup(new Questions(new Catalog(mapper), models)).build();
        var request = org.springframework.test.web.servlet.request.MockMvcRequestBuilders
            .post("/api/v1/questions/stream").param("provider", "ollama").param("model", "mock")
            .contentType("application/json")
            .content("""
                {"jurisdiction":"US-CA","text":"deposit"}
                """);
        var response = api.perform(request).andReturn().getResponse();
        assertEquals(200, response.getStatus());
        assertTrue(response.getContentType().startsWith("application/x-ndjson"));
        var frames = response.getContentAsString().lines().toList();
        assertTrue(mapper.readTree(frames.getFirst()).has("progress"));
        var result = mapper.readTree(frames.getLast()).path("result");
        assertEquals("unavailable", result.path("status").asText());
        assertFalse(result.path("sources").isEmpty());
    }

    @Test void ranksBundledSourcesWithinJurisdictionAndTopic() throws Exception {
        var catalog = new Catalog(mapper);
        var sources = catalog.find("US-CA", "deposit", "small claims");
        assertEquals("courts-deposits", sources.getFirst().id());
        assertTrue(catalog.find("IN-MH", "deposit", "small claims").isEmpty());
    }
}
