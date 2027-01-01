package legal;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.stereotype.Component;

import java.io.InputStream;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.SQLException;
import java.util.ArrayList;
import java.util.List;

@Component
class Catalog {
    record Source(String id, String jurisdiction, String topic, String title, String url,
                  String excerpt, String keywords, String reviewedOn) {
        boolean reviewed() {
            try {
                return reviewedOn != null && !java.time.LocalDate.parse(reviewedOn).isAfter(java.time.LocalDate.now())
                    && excerpt != null && !excerpt.isBlank() && id != null && !id.isBlank()
                    && url != null && url.startsWith("https://");
            } catch (java.time.DateTimeException invalid) {
                return false;
            }
        }

        int relevance(java.util.Set<String> terms) {
            var words = tokens(title + " " + keywords + " " + excerpt);
            return (int) terms.stream().filter(words::contains).count();
        }
    }

    private static java.util.Set<String> tokens(String text) {
        return java.util.Arrays.stream(text.toLowerCase(java.util.Locale.ROOT).split("[^a-z0-9]+"))
            .filter(word -> word.length() > 2).collect(java.util.stream.Collectors.toSet());
    }

    private final List<Source> bundled;
    @org.springframework.beans.factory.annotation.Autowired
    private SourceDesk desk;

    List<Source> bundled() {return bundled;}
    boolean external() {return database != null;}
    private final String database = System.getenv("DATABASE_URL");

    Catalog(ObjectMapper mapper) throws Exception {
        String path = System.getenv("SOURCE_CATALOG");
        try (InputStream stream = path == null
                ? Catalog.class.getResourceAsStream("/sources.json")
                : java.nio.file.Files.newInputStream(java.nio.file.Path.of(path))) {
            bundled = mapper.readValue(stream, new TypeReference<>() {});
        }
        if ("true".equals(System.getenv("IMPORT_CATALOG"))) {
            importSources();
        }
    }

    private Connection connect() throws SQLException {
        return DriverManager.getConnection(database, System.getenv("DB_USER"), System.getenv("DB_PASSWORD"));
    }

    private void importSources() throws SQLException {
        if (database == null) throw new IllegalStateException("DATABASE_URL is required for import");
        if (bundled.stream().anyMatch(source -> !source.reviewed())) {
            throw new IllegalStateException("Review and date all source entries before importing");
        }
        try (var connection = connect(); var sql = connection.createStatement()) {
            connection.setAutoCommit(false);
            sql.execute("""
                CREATE TABLE IF NOT EXISTS legal_sources (
                    id text PRIMARY KEY, jurisdiction text NOT NULL, topic text NOT NULL,
                    title text NOT NULL, url text NOT NULL, excerpt text NOT NULL,
                    keywords text NOT NULL, reviewed_on date NOT NULL
                )
                """);
            sql.execute("DELETE FROM legal_sources");
            try (var insert = connection.prepareStatement("INSERT INTO legal_sources VALUES (?, ?, ?, ?, ?, ?, ?, ?::date)")) {
                for (Source source : bundled) {
                    insert.setString(1, source.id());
                    insert.setString(2, source.jurisdiction());
                    insert.setString(3, source.topic());
                    insert.setString(4, source.title());
                    insert.setString(5, source.url());
                    insert.setString(6, source.excerpt());
                    insert.setString(7, source.keywords());
                    insert.setString(8, source.reviewedOn());
                    insert.addBatch();
                }
                insert.executeBatch();
            }
            connection.commit();
        }
    }

    List<Source> find(String jurisdiction, String topic, String question) throws Exception {
        if (database == null) {
            var terms = tokens(question);
            return (desk == null ? bundled : desk.live(bundled)).stream()
                .filter(source -> source.jurisdiction().equals(jurisdiction) && source.topic().equals(topic))
                .sorted(java.util.Comparator.comparing(Source::reviewed).reversed()
                    .thenComparing(java.util.Comparator.comparingInt((Source s) -> s.relevance(terms)).reversed())
                    .thenComparing(Source::id))
                .limit(4).toList();
        }
        try (var connection = connect(); var query = connection.prepareStatement("""
            SELECT *, ts_rank(to_tsvector('english', title || ' ' || keywords || ' ' || excerpt),
                              websearch_to_tsquery('english', ?)) AS relevance
            FROM legal_sources WHERE jurisdiction = ? AND topic = ?
            ORDER BY relevance DESC, id LIMIT 4
            """)) {
            query.setQueryTimeout(5);
            query.setString(1, question);
            query.setString(2, jurisdiction);
            query.setString(3, topic);
            try (var rows = query.executeQuery()) {
                List<Source> sources = new ArrayList<>();
                while (rows.next()) {
                    sources.add(new Source(rows.getString("id"), rows.getString("jurisdiction"),
                        rows.getString("topic"), rows.getString("title"), rows.getString("url"),
                        rows.getString("excerpt"), rows.getString("keywords"), rows.getString("reviewed_on")));
                }
                return sources;
            }
        }
    }
}
