package legal;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ResponseStatusException;
import java.net.URI;
import java.time.*;
import java.util.*;
import java.util.concurrent.TimeUnit;

@Component
class SourceDesk {
    record Entry(Catalog.Source draft, Catalog.Source published, boolean retired, int revision) {}
    record Change(String action, Catalog.Source source, int revision) {}
    private final Operations ops;
    private final ObjectMapper mapper;
    private volatile Map<String,Entry> cache;
    private volatile long expires;

    SourceDesk(Operations ops, ObjectMapper mapper) {
        this.ops = ops;
        this.mapper = mapper;
    }

    static boolean allowed(Catalog.Source source) {
        if (source == null || source.id()==null || !source.id().matches("[A-Za-z0-9_-]{1,80}")
            || source.title()==null || source.title().isBlank() || source.title().length()>200
            || source.excerpt()==null || source.excerpt().isBlank() || source.excerpt().length()>4000
            || source.keywords()==null || source.keywords().length()>500 || source.url()==null || source.url().length()>1500
            || !Arrays.asList("contract","repair","deposit").contains(source.topic())) return false;
        try {
            var url = URI.create(source.url());
            if (!"https".equals(url.getScheme()) || url.getUserInfo()!=null || url.getPort()!=-1 || url.getHost()==null) return false;
            return switch (String.valueOf(source.jurisdiction())) {
                case "US-CA" -> Set.of("leginfo.legislature.ca.gov","selfhelp.courts.ca.gov").contains(url.getHost());
                case "IN-MH" -> "contract".equals(source.topic()) && "www.indiacode.nic.in".equals(url.getHost());
                default -> false;
            };
        } catch (IllegalArgumentException invalid) {return false;}
    }

    private Map<String,Entry> managed() throws Exception {
        if (!ops.enabled()) return Map.of();
        if (cache==null || System.nanoTime()>=expires) {
            Map<String,Entry> result = new LinkedHashMap<>();
            for (var row : ops.db().collection("advisorSources").get().get(6,TimeUnit.SECONDS).getDocuments()) {
                result.put(row.getId(), mapper.convertValue(row.getData(),Entry.class));
            }
            cache = Map.copyOf(result);
            expires = System.nanoTime()+TimeUnit.SECONDS.toNanos(20);
        }
        return cache;
    }

    static Map<String,Entry> merge(List<Catalog.Source> base, Map<String,Entry> edits) {
        Map<String,Entry> combined = new LinkedHashMap<>();
        for (var s : base) combined.put(s.id(),new Entry(null,s,false,0));
        combined.putAll(edits);
        return combined;
    }

    Map<String,Entry> list(List<Catalog.Source> base) throws Exception {
        return merge(base,managed());
    }

    List<Catalog.Source> live(List<Catalog.Source> base) throws Exception {
        if (!ops.enabled()) return base;
        return list(base).values().stream().filter(e->!e.retired() && e.published()!=null)
            .map(Entry::published).toList();
    }

    static Entry change(Entry old, Change edit) {
        var s = edit.source();
        if (!allowed(s) || edit.action()==null) throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        int revision = old.revision()+1;
        return switch (edit.action()) {
            case "stage" -> new Entry(new Catalog.Source(s.id(),s.jurisdiction(),s.topic(),s.title(),
                s.url(),s.excerpt(),s.keywords(),null),old.published(),old.retired(),revision);
            case "approve" -> {
                if (!s.equals(old.draft())) throw new ResponseStatusException(HttpStatus.CONFLICT);
                yield new Entry(null,new Catalog.Source(s.id(),s.jurisdiction(),s.topic(),s.title(),
                    s.url(),s.excerpt(),s.keywords(),LocalDate.now(ZoneOffset.UTC).toString()),false,revision);
            }
            case "retire" -> new Entry(old.draft(),old.published(),true,revision);
            default -> throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        };
    }

    void update(List<Catalog.Source> base, Change edit) throws Exception {
        if (!allowed(edit.source())) throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        String id = edit.source().id();
        var old = list(base).getOrDefault(id,new Entry(null,null,false,0));
        if (old.revision()!=edit.revision()) {
            cache=null;
            throw new ResponseStatusException(HttpStatus.CONFLICT);
        }
        var next = change(old, edit);
        try {
            ops.replace(ops.db().collection("advisorSources").document(id),
                mapper.convertValue(next,new com.fasterxml.jackson.core.type.TypeReference<>() {}),old.revision());
        } finally {cache=null;}
    }
}
