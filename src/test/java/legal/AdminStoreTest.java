package legal;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.google.cloud.firestore.*;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.web.server.ResponseStatusException;

import java.util.*;
import static org.junit.jupiter.api.Assertions.*;

@EnabledIfEnvironmentVariable(named="FIRESTORE_EMULATOR_HOST",matches="127[.]0[.]0[.]1:[0-9]+")
class AdminStoreTest {
    @Test void isolatedAdminWorkflow() throws Exception {
        String project="demo-advisor-"+UUID.randomUUID().toString().substring(0,8);
        var mapper=new ObjectMapper();
        var options=FirestoreOptions.newBuilder().setProjectId(project)
            .setEmulatorHost(System.getenv("FIRESTORE_EMULATOR_HOST")).build();
        try (var store=options.getService()) {
            var ops=new Operations(project,mapper) {
                @Override Firestore db(){return store;}
                @Override String authenticate(String h,boolean admin){
                    if(admin) requireAdmin(Map.of("admin","administrator".equals(h)));
                    return "test";
                }
            };
            var catalog=new Catalog(mapper);
            var desk=new SourceDesk(ops,mapper);
            var api=new AdminApi(ops,catalog,desk);
            var admin="administrator";
            assertThrows(ResponseStatusException.class,()->api.dashboard("member"));
            store.document("users/one/chats/chat").set(Map.of("updated",FieldValue.serverTimestamp(),"turns","private sample")).get();
            store.document("users/one/files/file").set(Map.of("size",42L,"name","private sample")).get();
            store.document("users/two/cases/item").set(Map.of("notes","private sample")).get();
            var settings=new Operations.Settings(true,false,true,1,3.0,7.0,1000.0,null,"",0);
            api.settings(admin,settings);
            assertThrows(ResponseStatusException.class,()->api.settings(admin,settings));
            assertTrue(ops.reserveGemini());
            assertFalse(ops.reserveGemini());
            ops.record(Map.of("questions",2L));
            var entry=new Catalog.Source("sample","US-CA","repair","Sample","https://selfhelp.courts.ca.gov/test",
                "Fictional excerpt for tests.","",null);
            api.source(admin,new SourceDesk.Change("stage",entry,0));
            assertFalse(desk.live(catalog.bundled()).contains(entry));
            api.source(admin,new SourceDesk.Change("approve",entry,1));
            assertTrue(desk.live(catalog.bundled()).stream().anyMatch(s->s.id().equals("sample") && s.reviewed()));
            api.report("member",new AdminApi.Report("citation","US-CA","renter","sample"));
            var data=api.dashboard(admin);
            var json=mapper.valueToTree(data);
            assertFalse(json.toString().contains("private sample"));
            for (String name:List.of("chats","files","cases","owners","active")) assertEquals(1,json.path(name).asInt(),name);
            assertEquals(42,json.path("bytes").asInt());
            assertEquals(2,json.at("/usage/questions").asInt());
            api.resolve(admin,json.at("/reports/0/id").asText(),new AdminApi.Resolution(true));
            assertTrue(mapper.valueToTree(api.dashboard(admin)).at("/reports/0/resolved").asBoolean());
        }
    }
}
