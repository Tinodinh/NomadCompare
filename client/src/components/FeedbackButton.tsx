import { Button } from "@/components/ui/button";
import { MessageSquare } from "lucide-react";

const GOOGLE_FORM_URL = "https://docs.google.com/forms/d/e/1FAIpQLScghNx0oF-mXwj_3lukN4Xun7zUOyHBUke7aASCczHL18OcTg/viewform";

export default function FeedbackButton() {
  const handleClick = () => {
    window.open(GOOGLE_FORM_URL, "_blank", "noopener,noreferrer");
  };

  return (
    <Button 
      variant="outline" 
      size="sm"
      className="gap-2"
      onClick={handleClick}
      data-testid="button-feedback"
    >
      <MessageSquare className="w-4 h-4" />
      <span className="hidden sm:inline">Feedback</span>
    </Button>
  );
}
