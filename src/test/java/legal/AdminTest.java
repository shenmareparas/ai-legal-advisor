package legal;

import org.junit.jupiter.api.Test;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.beans.factory.annotation.Autowired;

import java.util.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(properties="ADVISOR_FIREBASE_PROJECT=")
@AutoConfigureMockMvc
class AdminTest {
    @Autowired MockMvc mvc;
    private final Catalog.Source source = new Catalog.Source("test","US-CA","deposit","Sample",
        "https://selfhelp.courts.ca.gov/test","Fictional test excerpt.","test","2020-01-01");

    @Test void onlyBooleanAdminClaimIsAccepted() {
        assertThrows(ResponseStatusException.class,()->Operations.requireAdmin(Map.of()));
        assertThrows(ResponseStatusException.class,()->Operations.requireAdmin(Map.of("admin","true")));
        assertThrows(ResponseStatusException.class,()->Operations.requireAdmin(Map.of("admin",false)));
        assertDoesNotThrow(()->Operations.requireAdmin(Map.of("admin",true)));
    }

    @Test void endpointsFailClosedWithoutCredentials() throws Exception {
        mvc.perform(get("/admin")).andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.forwardedUrl("/index.html"));
        mvc.perform(get("/api/v1/admin")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/v1/admin").header("Authorization","Bearer fake")).andExpect(status().isServiceUnavailable());
        for (var route : List.of(put("/api/v1/admin/settings"),post("/api/v1/admin/sources"),
                put("/api/v1/admin/reports/abc"),post("/api/v1/feedback"))) {
            mvc.perform(route.contentType("application/json").content("{}")).andExpect(status().isUnauthorized());
        }
    }

    @Test void editsNeverAutoApproveAndCannotSwapOutReviewedText() {
        var start=new SourceDesk.Entry(null,source,false,0);
        var stage=SourceDesk.change(start,new SourceDesk.Change("stage",source,0));
        assertNull(stage.draft().reviewedOn());
        assertEquals(source,stage.published());
        assertThrows(ResponseStatusException.class,()->SourceDesk.change(stage,new SourceDesk.Change("approve",source,1)));
        var approved=SourceDesk.change(stage,new SourceDesk.Change("approve",stage.draft(),1));
        assertTrue(approved.published().reviewed());
        assertNull(approved.draft());
        assertTrue(SourceDesk.change(approved,new SourceDesk.Change("retire",approved.published(),2)).retired());
    }

    @Test void rejectsUnapprovedPublisherAndWrongJurisdiction() {
        for (String url : List.of("http://www.indiacode.nic.in","https://www.indiacode.nic.in.example.org",
            "https://www.indiacode.nic.in","https://fake@selfhelp.courts.ca.gov/")) {
            assertFalse(SourceDesk.allowed(new Catalog.Source("a","US-CA","repair","Sample",url,"test","",null)));
        }
    }

    @Test void rejectsInvalidUsageLimitsAndCosts() {
        assertTrue(Operations.Settings.defaults().valid());
        assertFalse(new Operations.Settings(true,true,true,-1,null,null,null,null,"",0).valid());
        assertFalse(new Operations.Settings(true,true,true,1,Double.NaN,null,null,null,"",0).valid());
    }
}
