import { Mail, HelpCircle, ChevronDown, ChevronUp } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useState } from "react";

const faqs = [
  {
    q: "Why was my task rejected?",
    a: "Tasks are rejected if: the email was used personally, sold to someone else, not removed from your device, or the submitted details didn't exactly match what was shown in the task. Always copy-paste — never type.",
  },
  {
    q: "How do I remove the created email from my device?",
    a: "Open Gmail → tap your profile picture → tap 'Manage your Google Account' → tap the registered email → tap the 3 dots (⋮) → Remove account.",
  },
  {
    q: "When will my withdrawal be processed?",
    a: "Withdrawals are reviewed manually by the admin. This usually takes 1–3 working days. You'll see the status update in the Withdraw page.",
  },
  {
    q: "Why was my withdrawal rejected?",
    a: "Withdrawals can be rejected if your UPI ID is incorrect or inactive. If rejected, your balance is automatically refunded so you can try again.",
  },
  {
    q: "How many tasks can I do per day?",
    a: "You can complete as many tasks as available. However, Google limits Gmail creation to 3–4 accounts per device per day. Using multiple devices helps you earn more.",
  },
  {
    q: "How does the referral bonus work?",
    a: "Share your referral link. When a friend signs up through it and gets their first withdrawal approved, you automatically earn ₹5 added to your balance.",
  },
  {
    q: "Can I create a new Gmail every day on the same device?",
    a: "No — wait at least 2 days between creations on the same device. For example, create on Monday, then next on Wednesday. More devices = more daily tasks.",
  },
  {
    q: "The task timer expired — what happens?",
    a: "If the timer runs out before you submit, the task is released back to the pool. Request a new one and complete it within 30 minutes.",
  },
];

function FAQItem({ q, a }: { q: string; a: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="border border-border rounded-lg overflow-hidden">
      <button
        onClick={() => setOpen(!open)}
        className="w-full flex items-center justify-between px-4 py-3 text-left hover:bg-muted/40 transition-colors"
      >
        <span className="text-sm font-medium text-foreground pr-4">{q}</span>
        {open ? (
          <ChevronUp className="w-4 h-4 text-muted-foreground flex-shrink-0" />
        ) : (
          <ChevronDown className="w-4 h-4 text-muted-foreground flex-shrink-0" />
        )}
      </button>
      {open && (
        <div className="px-4 pb-4 pt-0">
          <p className="text-sm text-muted-foreground leading-relaxed">{a}</p>
        </div>
      )}
    </div>
  );
}

export default function SupportPage() {
  return (
    <div className="space-y-6 max-w-2xl mx-auto">
      <div>
        <h1 className="text-2xl font-bold text-foreground flex items-center gap-2">
          <HelpCircle className="w-6 h-6 text-primary" />
          Help & Support
        </h1>
        <p className="text-muted-foreground text-sm mt-0.5">
          Got a problem? We're here to help.
        </p>
      </div>

      {/* Contact options */}
      <Card className="border-border shadow-sm">
        <CardContent className="py-5 px-5 flex flex-col items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center">
            <Mail className="w-5 h-5 text-primary" />
          </div>
          <div>
            <p className="font-semibold text-foreground">Email Support</p>
            <p className="text-xs text-muted-foreground mt-0.5">
              For detailed issues — response within 24–48 hrs
            </p>
          </div>
          <Button
            variant="outline"
            className="w-full"
            onClick={() => window.open("mailto:mailrewards.in@gmail.com?subject=Mail%20Rewards%20Support", "_blank")}
            data-testid="button-email-support"
          >
            <Mail className="w-4 h-4 mr-2" />
            Send Email
          </Button>
        </CardContent>
      </Card>

      {/* FAQs */}
      <Card className="border-border shadow-sm">
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <HelpCircle className="w-4 h-4 text-primary" />
            Frequently Asked Questions
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 pt-0">
          {faqs.map((faq) => (
            <FAQItem key={faq.q} q={faq.q} a={faq.a} />
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
