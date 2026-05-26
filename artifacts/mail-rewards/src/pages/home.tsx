import { useState, useEffect, useCallback } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/lib/supabase";
import type { TaskPool, UserTask, Profile, Announcement } from "@/lib/supabase";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Loader2, Clock, CheckCircle2, XCircle, AlertCircle, IndianRupee, ListChecks, Gift, Copy, Check, Megaphone, X } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

const TASK_DURATION_SECS = 30 * 60;

function formatTime(secs: number) {
  const m = Math.floor(secs / 60).toString().padStart(2, "0");
  const s = (secs % 60).toString().padStart(2, "0");
  return `${m}:${s}`;
}

function StatusBadge({ status }: { status: string }) {
  if (status === "Approved") return <Badge className="bg-green-100 text-green-700 border-green-200">Approved +₹10</Badge>;
  if (status === "Rejected") return <Badge className="bg-red-100 text-red-700 border-red-200">Rejected</Badge>;
  return <Badge className="bg-orange-100 text-orange-700 border-orange-200">Pending</Badge>;
}

export default function HomePage() {
  const { user } = useAuth();
  const { toast } = useToast();

  const [profile, setProfile] = useState<Profile | null>(null);
  const [activeTask, setActiveTask] = useState<TaskPool | null>(null);
  const [timeLeft, setTimeLeft] = useState(0);
  const [taskHistory, setTaskHistory] = useState<UserTask[]>([]);
  const [loadingState, setLoadingState] = useState(true);
  const [requesting, setRequesting] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submittedEmail, setSubmittedEmail] = useState("");
  const [submittedName, setSubmittedName] = useState("");
  const [noTasksAvailable, setNoTasksAvailable] = useState(false);
  const [copied, setCopied] = useState(false);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [dismissedIds, setDismissedIds] = useState<Set<string>>(new Set());

  const cleanupExpiredTasks = useCallback(async () => {
    const cutoff = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    await supabase
      .from("task_pool")
      .delete()
      .lt("created_at", cutoff)
      .is("assigned_to", null);
  }, []);

  const loadData = useCallback(async () => {
    if (!user) return;

    cleanupExpiredTasks();

    const [profileRes, activeTaskRes, historyRes, announcementsRes] = await Promise.all([
      supabase.from("profiles").select("*").eq("id", user.id).single(),
      supabase.from("task_pool").select("*").eq("assigned_to", user.id).single(),
      supabase.from("user_tasks").select("*").eq("user_id", user.id).order("created_at", { ascending: false }),
      supabase.from("announcements").select("*").eq("is_active", true).order("created_at", { ascending: false }),
    ]);

    if (announcementsRes.data) setAnnouncements(announcementsRes.data as Announcement[]);

    if (profileRes.data) setProfile(profileRes.data as Profile);
    else {
      await supabase.from("profiles").upsert({ id: user.id, email: user.email, balance_rs: 0 });
    }

    if (activeTaskRes.data) {
      const task = activeTaskRes.data as TaskPool;
      setActiveTask(task);
      const assignedAt = new Date(task.assigned_at!).getTime();
      const elapsed = Math.floor((Date.now() - assignedAt) / 1000);
      const remaining = Math.max(TASK_DURATION_SECS - elapsed, 0);
      setTimeLeft(remaining);
      if (remaining === 0) {
        await expireTask(task.id);
        setActiveTask(null);
      }
    } else {
      setActiveTask(null);
    }

    if (historyRes.data) setTaskHistory(historyRes.data as UserTask[]);
    setLoadingState(false);
  }, [user]);

  const expireTask = async (taskId: string) => {
    await supabase
      .from("task_pool")
      .update({ assigned_to: null, assigned_at: null })
      .eq("id", taskId);
  };

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (!activeTask || timeLeft <= 0) return;
    const interval = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          clearInterval(interval);
          expireTask(activeTask.id).then(() => {
            setActiveTask(null);
            toast({ title: "Task expired", description: "The 30-minute window has passed. The task has been recycled.", variant: "destructive" });
          });
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [activeTask, timeLeft, toast]);

  const requestTask = async () => {
    if (!user) return;
    setRequesting(true);
    setNoTasksAvailable(false);

    const cutoff = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

    const { data: tasks } = await supabase
      .from("task_pool")
      .select("*")
      .is("assigned_to", null)
      .gte("created_at", cutoff)
      .order("created_at", { ascending: true })
      .limit(1);

    if (!tasks || tasks.length === 0) {
      setNoTasksAvailable(true);
      setRequesting(false);
      return;
    }

    const task = tasks[0] as TaskPool;
    const { error } = await supabase
      .from("task_pool")
      .update({ assigned_to: user.id, assigned_at: new Date().toISOString() })
      .eq("id", task.id)
      .is("assigned_to", null);

    if (error) {
      toast({ title: "Error", description: "Could not claim this task. Please try again.", variant: "destructive" });
      setRequesting(false);
      return;
    }

    const updated = { ...task, assigned_to: user.id, assigned_at: new Date().toISOString() };
    setActiveTask(updated);
    setTimeLeft(TASK_DURATION_SECS);
    setRequesting(false);
    toast({ title: "Task claimed!", description: "You have 30 minutes to complete it." });
  };

  const submitTask = async () => {
    if (!activeTask || !user) return;
    if (!submittedEmail.trim() || !submittedName.trim()) {
      toast({ title: "Missing fields", description: "Please fill in both fields.", variant: "destructive" });
      return;
    }
    setSubmitting(true);

    await supabase.from("user_tasks").insert({
      user_id: user.id,
      specific_names: activeTask.specific_names,
      submitted_email: submittedEmail.trim(),
      submitted_name: submittedName.trim(),
      status: "Pending",
    });

    await supabase.from("task_pool").delete().eq("id", activeTask.id);

    setActiveTask(null);
    setTimeLeft(0);
    setSubmittedEmail("");
    setSubmittedName("");
    setSubmitting(false);
    toast({ title: "Submitted!", description: "Your task is now pending review." });
    loadData();
  };

  if (loadingState) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  const timerPct = timeLeft / TASK_DURATION_SECS;
  const timerColor = timerPct > 0.5 ? "text-green-600" : timerPct > 0.2 ? "text-orange-500" : "text-red-500";

  const referralLink = profile?.referral_code
    ? `${window.location.origin}/?ref=${profile.referral_code}`
    : null;

  const copyReferralLink = async () => {
    if (!referralLink) return;
    await navigator.clipboard.writeText(referralLink);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
    toast({ title: "Copied!", description: "Referral link copied to clipboard." });
  };

  const visibleAnnouncements = announcements.filter((a) => !dismissedIds.has(a.id));

  return (
    <div className="space-y-6">
      {/* Announcement banners */}
      {visibleAnnouncements.length > 0 && (
        <div className="space-y-2">
          {visibleAnnouncements.map((ann) => (
            <div
              key={ann.id}
              data-testid={`banner-announcement-${ann.id}`}
              className="flex items-start gap-3 p-3 rounded-lg bg-primary/8 border border-primary/20"
            >
              <Megaphone className="w-4 h-4 text-primary flex-shrink-0 mt-0.5" />
              <p className="flex-1 text-sm text-foreground leading-snug">{ann.message}</p>
              <button
                data-testid={`button-dismiss-announcement-${ann.id}`}
                onClick={() => setDismissedIds((prev) => new Set([...prev, ann.id]))}
                className="text-muted-foreground hover:text-foreground transition-colors flex-shrink-0"
                aria-label="Dismiss"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      )}

      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Dashboard</h1>
          <p className="text-muted-foreground text-sm">Complete tasks to earn ₹10 per approval</p>
        </div>
        <Card className="border-primary/20 bg-primary/5">
          <CardContent className="py-2 px-4">
            <div className="flex items-center gap-1.5">
              <IndianRupee className="w-4 h-4 text-primary" />
              <span className="font-bold text-xl text-primary" data-testid="text-balance">
                {profile?.balance_rs ?? 0}
              </span>
              <span className="text-xs text-muted-foreground">balance</span>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card className="border-border shadow-sm">
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <ListChecks className="w-4 h-4 text-primary" />
            Active Task
          </CardTitle>
        </CardHeader>
        <CardContent>
          {!activeTask ? (
            <div className="text-center py-6">
              {noTasksAvailable ? (
                <div className="space-y-2">
                  <AlertCircle className="w-10 h-10 mx-auto text-orange-400" />
                  <p className="text-muted-foreground font-medium">Please wait a while... checking for fresh tasks.</p>
                  <p className="text-xs text-muted-foreground">No unassigned tasks available right now. Check back soon!</p>
                  <Button
                    variant="outline"
                    onClick={() => { setNoTasksAvailable(false); loadData(); }}
                    className="mt-2"
                    data-testid="button-refresh"
                  >
                    Refresh
                  </Button>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center mx-auto">
                    <ListChecks className="w-6 h-6 text-primary" />
                  </div>
                  <p className="text-muted-foreground">No active task. Request one to start earning!</p>

                  {/* Rejection rules warning */}
                  <div className="text-left bg-red-50 border border-red-200 rounded-lg p-3 space-y-1.5">
                    <div className="flex items-center gap-1.5 mb-1">
                      <AlertCircle className="w-4 h-4 text-red-500 flex-shrink-0" />
                      <p className="text-xs font-semibold text-red-700">Your task will be rejected if:</p>
                    </div>
                    <ul className="space-y-1 pl-1">
                      {[
                        "You sell the created email account to someone else",
                        "You use the created email account for personal use",
                        "You do not remove the created email account from your device after submission",
                        "The submitted details are not entered exactly the same as given in the task",
                      ].map((rule) => (
                        <li key={rule} className="flex items-start gap-1.5">
                          <XCircle className="w-3.5 h-3.5 text-red-400 flex-shrink-0 mt-0.5" />
                          <span className="text-xs text-red-600">{rule}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  {/* Task instructions */}
                  <div className="text-left bg-blue-50 border border-blue-200 rounded-lg p-3 space-y-3">
                    <div className="flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4 text-blue-500 flex-shrink-0" />
                      <p className="text-xs font-semibold text-blue-700">How to complete a task:</p>
                    </div>

                    {/* Steps */}
                    <ol className="space-y-1.5 pl-1">
                      {[
                        { n: "1", text: "Tap the task name above and copy it exactly." },
                        { n: "2", text: "Open Gmail (or any required app) and create a new account using the copied name as the username — do NOT type it manually, paste it." },
                        { n: "3", text: "Once created, paste the exact email and your name into the submission form below and hit Submit." },
                        { n: "4", text: "After submitting, remove the account from Gmail — open Gmail → tap your profile picture → tap Manage your Google Account → tap the registered email → tap the 3 dots (⋮) → Remove account." },
                      ].map(({ n, text }) => (
                        <li key={n} className="flex items-start gap-2">
                          <span className="w-4 h-4 rounded-full bg-blue-200 text-blue-700 text-[10px] font-bold flex items-center justify-center flex-shrink-0 mt-0.5">{n}</span>
                          <span className="text-xs text-blue-700">{text}</span>
                        </li>
                      ))}
                    </ol>

                    <div className="border-t border-blue-200 pt-2 space-y-1.5">
                      <p className="text-xs font-semibold text-blue-700">Earn more with multiple devices:</p>
                      <ul className="space-y-1.5 pl-1">
                        {[
                          "You can create 1 Gmail every 2 days per device — e.g. create on Monday, next one on Wednesday on the same phone.",
                          "More devices = more tasks per day. Use your phone, tablet, or a second phone to complete extra tasks.",
                          "Google will block new account creation if you make more than 3–4 Gmail accounts on the same device in one day — always space them out.",
                        ].map((tip) => (
                          <li key={tip} className="flex items-start gap-1.5">
                            <CheckCircle2 className="w-3.5 h-3.5 text-blue-400 flex-shrink-0 mt-0.5" />
                            <span className="text-xs text-blue-600">{tip}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>

                  <Button
                    onClick={requestTask}
                    disabled={requesting}
                    data-testid="button-request-task"
                    className="mt-2"
                  >
                    {requesting ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" />Checking...</> : "Request Task"}
                  </Button>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              <div className="p-3 bg-muted/50 rounded-lg space-y-2">
                <div className="flex items-center justify-between mb-1">
                  <p className="text-xs text-muted-foreground uppercase tracking-wide font-medium">Task Details</p>
                  <div className="flex items-center gap-1">
                    <Clock className={`w-4 h-4 ${timerColor}`} />
                    <span className={`font-mono font-bold text-sm ${timerColor}`} data-testid="text-timer">
                      {formatTime(timeLeft)}
                    </span>
                  </div>
                </div>
                {activeTask.specific_names.split("\n").map((line, i) => {
                  const colonIdx = line.indexOf(":");
                  const label = colonIdx !== -1 ? line.slice(0, colonIdx).trim() : null;
                  const value = colonIdx !== -1 ? line.slice(colonIdx + 1).trim() : line.trim();
                  return (
                    <div key={i} className="flex items-center justify-between gap-2 bg-background border border-border rounded-md px-3 py-2">
                      <div className="min-w-0">
                        {label && <p className="text-[10px] text-muted-foreground uppercase tracking-wide leading-none mb-0.5">{label}</p>}
                        <p className="font-semibold text-foreground text-sm font-mono" data-testid={`text-task-field-${i}`}>{value}</p>
                      </div>
                      <button
                        onClick={() => { navigator.clipboard.writeText(value); toast({ title: `Copied!`, description: `"${value}" copied to clipboard.` }); }}
                        className="flex-shrink-0 flex items-center gap-1 text-xs text-primary hover:text-primary/80 transition-colors px-2 py-1 rounded-md hover:bg-primary/10"
                        data-testid={`button-copy-field-${i}`}
                      >
                        <Copy className="w-3 h-3" />
                        Copy
                      </button>
                    </div>
                  );
                })}
              </div>

              <div className="border border-border rounded-lg p-4 space-y-3">
                <p className="text-sm font-medium text-foreground">Submit your completion details:</p>
                <div className="space-y-1.5">
                  <Label htmlFor="submitted-email">Submitted Email</Label>
                  <Input
                    id="submitted-email"
                    data-testid="input-submitted-email"
                    type="email"
                    placeholder="email@example.com"
                    value={submittedEmail}
                    onChange={(e) => setSubmittedEmail(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="submitted-name">Submitted Name Used</Label>
                  <Input
                    id="submitted-name"
                    data-testid="input-submitted-name"
                    placeholder="Full name used"
                    value={submittedName}
                    onChange={(e) => setSubmittedName(e.target.value)}
                  />
                </div>
                <Button
                  onClick={submitTask}
                  disabled={submitting}
                  data-testid="button-confirm-submission"
                  className="w-full"
                >
                  {submitting ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" />Submitting...</> : "Confirm Submission"}
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {referralLink && (
        <Card className="border-green-200 dark:border-green-800 bg-green-50/50 dark:bg-green-950/20 shadow-sm">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base text-green-800 dark:text-green-300">
              <Gift className="w-4 h-4" />
              Refer &amp; Earn ₹5
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <p className="text-sm text-green-700 dark:text-green-400">
              Share your link. When a friend signs up and gets their <strong>first withdrawal approved</strong>, you earn <strong>₹5</strong> automatically.
            </p>
            <div className="flex items-center gap-2">
              <div className="flex-1 min-w-0 bg-white dark:bg-green-950/40 border border-green-200 dark:border-green-700 rounded-lg px-3 py-2">
                <p
                  className="text-xs font-mono text-green-800 dark:text-green-300 truncate"
                  data-testid="text-referral-link"
                >
                  {referralLink}
                </p>
              </div>
              <Button
                size="sm"
                variant="outline"
                onClick={copyReferralLink}
                data-testid="button-copy-referral"
                className="border-green-300 dark:border-green-700 text-green-700 dark:text-green-300 hover:bg-green-100 dark:hover:bg-green-900/30 flex-shrink-0"
              >
                {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                <span className="ml-1.5">{copied ? "Copied!" : "Copy"}</span>
              </Button>
            </div>
            {profile?.referred_by && !profile.referral_rewarded && (
              <p className="text-xs text-green-600 dark:text-green-500">
                You joined via a referral link. Your referrer will earn ₹5 when your first withdrawal is approved.
              </p>
            )}
          </CardContent>
        </Card>
      )}

      <Card className="border-border shadow-sm">
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <CheckCircle2 className="w-4 h-4 text-primary" />
            Task History
          </CardTitle>
        </CardHeader>
        <CardContent>
          {taskHistory.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              <XCircle className="w-8 h-8 mx-auto mb-2 opacity-40" />
              <p className="text-sm">No tasks submitted yet. Complete your first task to see history here.</p>
            </div>
          ) : (
            <div className="space-y-2">
              {taskHistory.map((t) => (
                <div
                  key={t.id}
                  data-testid={`card-task-${t.id}`}
                  className="flex items-start justify-between p-3 rounded-lg border border-border hover:bg-muted/30 transition-colors"
                >
                  <div className="min-w-0 flex-1">
                    <p className="font-medium text-sm text-foreground truncate">{t.specific_names}</p>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {t.submitted_email} &middot; {t.submitted_name}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {new Date(t.created_at).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}
                    </p>
                  </div>
                  <div className="ml-3 flex-shrink-0">
                    <StatusBadge status={t.status} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
