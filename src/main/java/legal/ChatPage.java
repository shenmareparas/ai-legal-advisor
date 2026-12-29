package legal;

import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.GetMapping;

@Controller
public class ChatPage {
    @GetMapping({"/chat", "/chat/"})
    public String chat() {
        return "forward:/index.html";
    }
}
