package legal;

import com.google.cloud.firestore.*;
import org.springframework.http.*;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import java.time.*;
import java.util.*;
import java.util.concurrent.TimeUnit;

@RestController
@RequestMapping("/api/v1")
class AdminApi {
    record Report(String reason,String jurisdiction,String topic,String sourceId) {}
    record Resolution(boolean resolved) {}
    private final Operations ops;
    private final Catalog catalog;
    private final SourceDesk desk;

    AdminApi(Operations ops,Catalog catalog,SourceDesk desk) {
        this.ops=ops;
        this.catalog=catalog;
        this.desk=desk;
    }

    @ModelAttribute
    void noCache(jakarta.servlet.http.HttpServletResponse response) {
        response.setHeader("Cache-Control","private, no-store");
    }

    @GetMapping("/admin")
    Map<String,Object> dashboard(@RequestHeader(value="Authorization",required=false) String token) throws Exception {
        ops.authenticate(token,true);
        var db = ops.db();
        var result = new LinkedHashMap<String,Object>();
        result.put("month",Operations.month());
        result.put("usage",ops.usage());
        result.put("settings",ops.settings());
        result.put("missed",ops.failedWrites());
        result.put("sources",catalog.external() ? Map.of() : desk.list(catalog.bundled()));
        result.put("external",catalog.external());
        var reports = db.collection("advisorReports").orderBy("created", Query.Direction.DESCENDING)
            .limit(100).get().get(8,TimeUnit.SECONDS).getDocuments();
        result.put("reports",reports.stream().map(row->{
            var data = new HashMap<>(row.getData());
            data.put("id",row.getId());
            return data;
        }).toList());
        // Only project timestamps. Never bring chat bodies, attachments or case notes into analytics.
        var owners = new HashSet<String>();
        var recent = new HashSet<String>();
        long cutoff = Instant.now().minus(Duration.ofDays(30)).getEpochSecond();
        var query = db.collectionGroup("chats").select("updated").limit(500);
        int chats = 0;
        while (true) {
            var batch = query.get().get(8,TimeUnit.SECONDS).getDocuments();
            for (var row : batch) {
                var parent = row.getReference().getParent().getParent();
                if (parent==null || !"users".equals(parent.getParent().getId())) continue;
                chats++;
                owners.add(parent.getId());
                var updated = row.getTimestamp("updated");
                if (updated!=null && updated.getSeconds()>=cutoff) recent.add(parent.getId());
            }
            if (batch.size()<500) break;
            query = query.startAfter(batch.getLast());
        }
        result.put("chats",chats);
        result.put("owners",owners.size());
        result.put("active",recent.size());
        var count = AggregateField.count();
        var bytes = AggregateField.sum("size");
        var files = db.collectionGroup("files").aggregate(count,bytes).get().get(8,TimeUnit.SECONDS);
        result.put("files", files.get(count));
        result.put("bytes", files.get(bytes));
        result.put("cases",db.collectionGroup("cases").count().get().get(8,TimeUnit.SECONDS).getCount());
        return result;
    }

    @PutMapping("/admin/settings")
    void settings(@RequestHeader(value="Authorization",required=false) String token,
                  @RequestBody Operations.Settings value) throws Exception {
        ops.authenticate(token,true);
        ops.saveSettings(value);
    }

    @PostMapping("/admin/sources")
    void source(@RequestHeader(value="Authorization",required=false) String token,
                @RequestBody SourceDesk.Change edit) throws Exception {
        ops.authenticate(token,true);
        if (catalog.external()) throw new ResponseStatusException(HttpStatus.CONFLICT);
        desk.update(catalog.bundled(),edit);
    }

    @PostMapping("/feedback")
    void report(@RequestHeader(value="Authorization",required=false) String token,
                @RequestBody Report report) throws Exception {
        ops.authenticate(token,false);
        if (!ops.settings().feedback()) throw new ResponseStatusException(HttpStatus.FORBIDDEN);
        if (!Arrays.asList("incorrect","citation","irrelevant","unclear").contains(report.reason())
            || !Arrays.asList("US-CA","IN-MH").contains(report.jurisdiction())
            || !Arrays.asList("renter","contract","research").contains(report.topic()))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        String id = report.sourceId()==null ? "" : report.sourceId();
        if (!id.isEmpty() && (id.length()>80 || desk.live(catalog.bundled()).stream()
            .noneMatch(s->s.id().equals(id) && s.jurisdiction().equals(report.jurisdiction()))))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        ops.db().collection("advisorReports").add(Map.of("created",System.currentTimeMillis(),
            "reason",report.reason(),"jurisdiction",report.jurisdiction(),"topic",report.topic(),
            "sourceId",id,"resolved",false)).get(5,TimeUnit.SECONDS);
    }

    @PutMapping("/admin/reports/{id}")
    void resolve(@RequestHeader(value="Authorization",required=false) String token,
                 @PathVariable String id, @RequestBody Resolution body) throws Exception {
        ops.authenticate(token,true);
        if (!id.matches("[a-zA-Z0-9]{20}")) throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        ops.db().collection("advisorReports").document(id).update("resolved",body.resolved()).get(5,TimeUnit.SECONDS);
    }
}
