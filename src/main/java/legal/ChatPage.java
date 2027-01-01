package legal;

import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.GetMapping;

@Controller
public class ChatPage {
    @GetMapping({"/admin", "/admin/", "/chat", "/chat/", "/login", "/login/", "/signup", "/signup/", "/forgot-password", "/forgot-password/"})
    public String chat() {
        return "forward:/index.html";
    }
}
