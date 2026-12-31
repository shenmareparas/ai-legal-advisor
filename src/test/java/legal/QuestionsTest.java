package legal;

import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class QuestionsTest {
    private final Questions api = new Questions(null, null);

    @Test void health() {
        assertEquals("UP", api.health());
    }

    @Test void requiresQuestionAndJurisdictionBeforeLookup() {
        for (String text : new String[]{"", " ", "x".repeat(3001)}) {
            assertEquals("needs_clarification", api.answer(
                new Questions.Request(null, "US-CA", text, null, null)).status());
        }
        var reply = api.answer(new Questions.Request(null, "UNKNOWN", "deposit", null, null));
        assertEquals("needs_clarification", reply.status());
        assertTrue(reply.sources().isEmpty());
    }

    @Test void rejectsOversizeAttachment() {
        var request = new Questions.Request(null, "US-CA", "deposit", null, "x".repeat(12001));
        assertEquals("needs_clarification", api.answer(request).status());
    }
}
