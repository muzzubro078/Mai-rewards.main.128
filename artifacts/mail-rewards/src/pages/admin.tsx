import { useState, useEffect, useCallback, useRef } from "react";
import { useLocation } from "wouter";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/lib/supabase";
import type { UserTask, Withdrawal, Announcement } from "@/lib/supabase";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Loader2, ShieldCheck, PlusCircle, ClipboardList, Banknote, CheckCircle, XCircle, Megaphone, Trash2, Users, IndianRupee, ListChecks, PackageOpen, Search, Clock, Eye, EyeOff, RefreshCw, Radio } from "lucide-react";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import type { TaskPool } from "@/lib/supabase";

type Tab = "add" | "review" | "payouts" | "announcements" | "users" | "pool";

type UserRow = {
  id: string;
  email: string;
  balance_rs: number;
  referral_code: string | null;
  approvedTasks: number;
  joinedAt: string;
};

export default function AdminPage() {
  const { user, isAdmin, loading: authLoading } = useAuth();
  const [, setLocation] = useLocation();
  const { toast } = useToast();

  const [tab, setTab] = useState<Tab>("add");
  const [bulkNames, setBulkNames] = useState("");
  const [addingTasks, setAddingTasks] = useState(false);
  const [pendingTasks, setPendingTasks] = useState<UserTask[]>([]);
  const [pendingWithdrawals, setPendingWithdrawals] = useState<Withdrawal[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [newMessage, setNewMessage] = useState("");
  const [postingAnnouncement, setPostingAnnouncement] = useState(false);
  const [loadingData, setLoadingData] = useState(true);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [allUsers, setAllUsers] = useState<UserRow[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [userSearch, setUserSearch] = useState("");
  const [taskPoolList, setTaskPoolList] = useState<TaskPool[]>([]);
  const [loadingPool, setLoadingPool] = useState(false);
  const [expandedPoolId, setExpandedPoolId] = useState<string | null>(null);
  const [deletingExpired, setDeletingExpired] = useState(false);

  const [stats, setStats] = useState({
    totalUsers: 0,
    totalApprovedTasks: 0,
    totalPayoutsRs: 0,
    availableTaskPool: 0,
  });
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [isLive, setIsLive] = useState(false);
  const realtimeChannelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);

  const loadData = useCallback(async () => {
    setLoadingData(true);
    const [tasksRes, withdrawalsRes, announcementsRes, usersCount, approvedTasksCount, approvedWithdrawals, availablePool] = await Promise.all([
      supabase.from("user_tasks").select("*").eq("status", "Pending").order("created_at", { ascending: true }),
      supabase.from("withdrawals").select("*").eq("status", "Pending").order("created_at", { ascending: true }),
      supabase.from("announcements").select("*").order("created_at", { ascending: false }),
      supabase.from("profiles").select("id", { count: "exact", head: true }),
      supabase.from("user_tasks").select("id", { count: "exact", head: true }).eq("status", "Approved"),
      supabase.from("withdrawals").select("amount_in_rs").eq("status", "Approved"),
      supabase.from("task_pool").select("id", { count: "exact", head: true }).is("assigned_to", null).gte("created_at", new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString()),
    ]);
    if (tasksRes.data) setPendingTasks(tasksRes.data as UserTask[]);
    if (withdrawalsRes.data) setPendingWithdrawals(withdrawalsRes.data as Withdrawal[]);
    if (announcementsRes.data) setAnnouncements(announcementsRes.data as Announcement[]);
    const totalPayouts = (approvedWithdrawals.data ?? []).reduce((sum, w) => sum + (w.amount_in_rs ?? 0), 0);
    setStats({
      totalUsers: usersCount.count ?? 0,
      totalApprovedTasks: approvedTasksCount.count ?? 0,
      totalPayoutsRs: totalPayouts,
      availableTaskPool: availablePool.count ?? 0,
    });
    setLastUpdated(new Date());
    setLoadingData(false);
  }, []);

  useEffect(() => {
    if (!authLoading && (!user || !isAdmin)) {
      setLocation("/");
    }
  }, [authLoading, user, isAdmin, setLocation]);

  useEffect(() => {
    if (isAdmin) loadData();
  }, [isAdmin, loadData]);

  useEffect(() => {
    if (!isAdmin) return;

    const channel = supabase
      .channel("admin-realtime-stats")
      .on("postgres_changes", { event: "*", schema: "public", table: "user_tasks" }, () => loadData())
      .on("postgres_changes", { event: "*", schema: "public", table: "withdrawals" }, () => loadData())
      .on("postgres_changes", { event: "*", schema: "public", table: "profiles" }, () => loadData())
      .on("postgres_changes", { event: "*", schema: "public", table: "task_pool" }, () => loadData())
      .subscribe((status) => {
        setIsLive(status === "SUBSCRIBED");
      });

    realtimeChannelRef.current = channel;

    return () => {
      supabase.removeChannel(channel);
      setIsLive(false);
    };
  }, [isAdmin, loadData]);

  const addTasks = async () => {
    // Split by blank lines to get individual task blocks
    const blocks = bulkNames
      .split(/\n\s*\n/)
      .map((b) => b.trim())
      .filter(Boolean);
    if (blocks.length === 0) {
      toast({ title: "No tasks entered", variant: "destructive" });
      return;
    }
    setAddingTasks(true);
    const rows = blocks.map((block) => ({ specific_names: block }));
    const { error } = await supabase.from("task_pool").insert(rows);
    if (error) {
      toast({ title: "Error adding tasks", description: error.message, variant: "destructive" });
    } else {
      toast({ title: `${rows.length} task(s) added!`, description: "They are now available to users." });
      setBulkNames("");
    }
    setAddingTasks(false);
  };

  const approveTask = async (task: UserTask) => {
    setActionLoading(task.id);
    await supabase.from("user_tasks").update({ status: "Approved" }).eq("id", task.id);
    await supabase.rpc("increment_balance", { p_user_id: task.user_id, p_amount: 10 });
    toast({ title: "Task approved! ₹10 added to user." });
    setPendingTasks((prev) => prev.filter((t) => t.id !== task.id));
    setActionLoading(null);
  };

  const rejectTask = async (task: UserTask) => {
    setActionLoading(task.id + "-reject");
    await supabase.from("user_tasks").update({ status: "Rejected" }).eq("id", task.id);
    toast({ title: "Task rejected." });
    setPendingTasks((prev) => prev.filter((t) => t.id !== task.id));
    setActionLoading(null);
  };

  const approveWithdrawal = async (w: Withdrawal) => {
    setActionLoading(w.id);
    await supabase.from("withdrawals").update({ status: "Approved" }).eq("id", w.id);

    const { data: userProfile } = await supabase
      .from("profiles")
      .select("referred_by, referral_rewarded")
      .eq("id", w.user_id)
      .single();

    if (userProfile?.referred_by && !userProfile.referral_rewarded) {
      const { count } = await supabase
        .from("withdrawals")
        .select("id", { count: "exact", head: true })
        .eq("user_id", w.user_id)
        .eq("status", "Approved");

      if ((count ?? 0) <= 1) {
        await supabase.rpc("increment_balance", { p_user_id: userProfile.referred_by, p_amount: 5 });
        await supabase.from("profiles").update({ referral_rewarded: true }).eq("id", w.user_id);
      }
    }

    toast({ title: "Withdrawal approved & marked as paid." });
    setPendingWithdrawals((prev) => prev.filter((x) => x.id !== w.id));
    setActionLoading(null);
  };

  const rejectWithdrawal = async (w: Withdrawal) => {
    setActionLoading(w.id + "-reject");
    await supabase.from("withdrawals").update({ status: "Rejected" }).eq("id", w.id);
    await supabase.rpc("increment_balance", { p_user_id: w.user_id, p_amount: w.amount_in_rs });
    toast({ title: "Withdrawal rejected. Amount refunded to user." });
    setPendingWithdrawals((prev) => prev.filter((x) => x.id !== w.id));
    setActionLoading(null);
  };

  const postAnnouncement = async () => {
    if (!newMessage.trim()) {
      toast({ title: "Message is empty", variant: "destructive" });
      return;
    }
    setPostingAnnouncement(true);
    const { data, error } = await supabase
      .from("announcements")
      .insert({ message: newMessage.trim(), is_active: true })
      .select()
      .single();
    if (error) {
      toast({ title: "Failed to post", description: error.message, variant: "destructive" });
    } else {
      toast({ title: "Announcement posted!", description: "All users will see it on their dashboard." });
      setAnnouncements((prev) => [data as Announcement, ...prev]);
      setNewMessage("");
    }
    setPostingAnnouncement(false);
  };

  const toggleAnnouncement = async (ann: Announcement) => {
    setActionLoading(ann.id);
    const { error } = await supabase
      .from("announcements")
      .update({ is_active: !ann.is_active })
      .eq("id", ann.id);
    if (!error) {
      setAnnouncements((prev) =>
        prev.map((a) => (a.id === ann.id ? { ...a, is_active: !a.is_active } : a))
      );
      toast({ title: ann.is_active ? "Announcement hidden" : "Announcement shown again" });
    }
    setActionLoading(null);
  };

  const deleteAnnouncement = async (id: string) => {
    setActionLoading(id + "-delete");
    await supabase.from("announcements").delete().eq("id", id);
    setAnnouncements((prev) => prev.filter((a) => a.id !== id));
    toast({ title: "Announcement deleted." });
    setActionLoading(null);
  };

  const loadTaskPool = useCallback(async () => {
    setLoadingPool(true);
    const { data } = await supabase
      .from("task_pool")
      .select("*")
      .order("created_at", { ascending: false });
    if (data) setTaskPoolList(data as TaskPool[]);
    setLoadingPool(false);
  }, []);

  const deletePoolTask = async (id: string) => {
    setActionLoading(id + "-pool-delete");
    await supabase.from("task_pool").delete().eq("id", id);
    setTaskPoolList((prev) => prev.filter((t) => t.id !== id));
    toast({ title: "Task removed from pool." });
    setActionLoading(null);
    loadData();
  };

  const deleteExpiredTasks = async () => {
    setDeletingExpired(true);
    const cutoff = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    await supabase.from("task_pool").delete().lt("created_at", cutoff).is("assigned_to", null);
    toast({ title: "Expired tasks cleared.", description: "All unassigned tasks older than 24 hours have been removed." });
    await loadTaskPool();
    await loadData();
    setDeletingExpired(false);
  };

  const loadUsers = useCallback(async () => {
    if (allUsers.length > 0) return; // already loaded
    setLoadingUsers(true);
    const [profilesRes, taskCountsRes] = await Promise.all([
      supabase.from("profiles").select("id, email, balance_rs, referral_code, created_at").order("created_at", { ascending: false }),
      supabase.from("user_tasks").select("user_id").eq("status", "Approved"),
    ]);
    if (profilesRes.data && taskCountsRes.data) {
      const taskMap: Record<string, number> = {};
      for (const t of taskCountsRes.data) {
        taskMap[t.user_id] = (taskMap[t.user_id] ?? 0) + 1;
      }
      const rows: UserRow[] = profilesRes.data.map((p) => ({
        id: p.id,
        email: p.email ?? "—",
        balance_rs: p.balance_rs ?? 0,
        referral_code: p.referral_code,
        approvedTasks: taskMap[p.id] ?? 0,
        joinedAt: p.created_at ?? "",
      }));
      setAllUsers(rows);
    }
    setLoadingUsers(false);
  }, [allUsers.length]);

  if (authLoading || !isAdmin) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  useEffect(() => {
    if (tab === "users") loadUsers();
  }, [tab, loadUsers]);

  useEffect(() => {
    if (tab === "pool") loadTaskPool();
  }, [tab, loadTaskPool]);

  const tabs: { key: Tab; label: string; icon: typeof PlusCircle; count?: number }[] = [
    { key: "add", label: "Add Tasks", icon: PlusCircle },
    { key: "pool", label: "Task Pool", icon: PackageOpen, count: stats.availableTaskPool },
    { key: "review", label: "Review", icon: ClipboardList, count: pendingTasks.length },
    { key: "payouts", label: "Withdrawals", icon: Banknote, count: pendingWithdrawals.length },
    { key: "announcements", label: "Notices", icon: Megaphone },
    { key: "users", label: "All Users", icon: Users },
  ];

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 bg-primary rounded-xl flex items-center justify-center">
          <ShieldCheck className="w-5 h-5 text-primary-foreground" />
        </div>
        <div>
          <h1 className="text-2xl font-bold text-foreground">Admin Dashboard</h1>
          <p className="text-xs text-muted-foreground">Restricted access</p>
        </div>
      </div>

      {/* Live stats */}
      <div className="space-y-2">
        <div className="flex items-center justify-between px-0.5">
          <div className="flex items-center gap-2">
            <Radio className={`w-3.5 h-3.5 ${isLive ? "text-green-500" : "text-muted-foreground"}`} />
            <span className={`text-xs font-medium ${isLive ? "text-green-600" : "text-muted-foreground"}`}>
              {isLive ? "Live" : "Connecting…"}
            </span>
          </div>
          {lastUpdated && (
            <span className="text-xs text-muted-foreground">
              Updated {lastUpdated.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", second: "2-digit" })}
            </span>
          )}
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[
            { label: "Total Users", value: stats.totalUsers, icon: Users, color: "text-blue-500" },
            { label: "Tasks Approved", value: stats.totalApprovedTasks, icon: ListChecks, color: "text-green-500" },
            { label: "Total Paid Out", value: `₹${stats.totalPayoutsRs}`, icon: IndianRupee, color: "text-primary" },
            { label: "Tasks Available", value: stats.availableTaskPool, icon: PackageOpen, color: "text-orange-500" },
          ].map(({ label, value, icon: Icon, color }) => (
            <Card key={label} className="border-border shadow-sm">
              <CardContent className="py-3 px-4">
                <div className="flex items-center gap-2 mb-1">
                  <Icon className={`w-4 h-4 ${color}`} />
                  <p className="text-xs text-muted-foreground">{label}</p>
                </div>
                <p className="text-2xl font-bold text-foreground">
                  {loadingData ? <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" /> : value}
                </p>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap gap-0 border-b border-border">
        {tabs.map(({ key, label, icon: Icon, count }) => (
          <button
            key={key}
            data-testid={`tab-${key}`}
            onClick={() => setTab(key)}
            className={`flex items-center gap-1.5 px-4 py-2 text-sm font-medium border-b-2 transition-colors -mb-px ${
              tab === key
                ? "border-primary text-primary"
                : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            <Icon className="w-4 h-4" />
            {label}
            {count !== undefined && count > 0 && (
              <span className="bg-primary text-primary-foreground text-xs rounded-full px-1.5 py-0.5 ml-0.5 leading-none">
                {count}
              </span>
            )}
          </button>
        ))}
      </div>

      {tab === "add" && (
        <Card className="border-border shadow-sm">
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Add Task Blocks</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {/* Format guide */}
            <div className="bg-muted/60 border border-border rounded-lg p-3 space-y-1.5">
              <p className="text-xs font-semibold text-foreground">Task format — one field per line:</p>
              <pre className="text-xs text-muted-foreground font-mono leading-relaxed whitespace-pre-wrap">{`Name: JohnSmith2024
First Name: John
Last Name: Smith
Email: johnsmith2024@gmail.com
Password: John@1234`}</pre>
              <p className="text-xs text-muted-foreground">Each task is one block of lines. Separate multiple tasks with a blank line.</p>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="bulk-names">Enter task details (one field per line)</Label>
              <Textarea
                id="bulk-names"
                data-testid="textarea-bulk-names"
                placeholder={`Name: JohnSmith2024\nFirst Name: John\nLast Name: Smith\nEmail: johnsmith2024@gmail.com\nPassword: John@1234`}
                value={bulkNames}
                onChange={(e) => setBulkNames(e.target.value)}
                rows={14}
                className="font-mono text-sm"
              />
              <p className="text-xs text-muted-foreground">
                {bulkNames.split(/\n\s*\n/).map(b => b.trim()).filter(Boolean).length} task(s) ready to add
              </p>
            </div>
            <Button onClick={addTasks} disabled={addingTasks || !bulkNames.trim()} data-testid="button-add-tasks">
              {addingTasks ? (
                <><Loader2 className="w-4 h-4 mr-2 animate-spin" />Adding...</>
              ) : (
                <><PlusCircle className="w-4 h-4 mr-2" />Add to Task Pool</>
              )}
            </Button>
          </CardContent>
        </Card>
      )}

      {tab === "pool" && (
        <div className="space-y-3">
          {/* Actions bar */}
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <p className="text-sm text-muted-foreground">
              {taskPoolList.length} task{taskPoolList.length !== 1 ? "s" : ""} in pool total
            </p>
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={loadTaskPool}
                disabled={loadingPool}
              >
                <RefreshCw className={`w-4 h-4 mr-1.5 ${loadingPool ? "animate-spin" : ""}`} />
                Refresh
              </Button>
              <Button
                variant="destructive"
                size="sm"
                onClick={deleteExpiredTasks}
                disabled={deletingExpired}
              >
                {deletingExpired ? (
                  <><Loader2 className="w-4 h-4 mr-1.5 animate-spin" />Clearing...</>
                ) : (
                  <><Trash2 className="w-4 h-4 mr-1.5" />Delete Expired</>
                )}
              </Button>
            </div>
          </div>

          {loadingPool ? (
            <div className="flex items-center justify-center h-40">
              <Loader2 className="w-6 h-6 animate-spin text-primary" />
            </div>
          ) : taskPoolList.length === 0 ? (
            <Card className="border-border shadow-sm">
              <CardContent className="py-12 text-center text-muted-foreground">
                <PackageOpen className="w-10 h-10 mx-auto mb-2 opacity-40" />
                <p>No tasks in the pool.</p>
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-2">
              {taskPoolList.map((t) => {
                const createdAt = new Date(t.created_at);
                const ageMs = Date.now() - createdAt.getTime();
                const ageHrs = Math.floor(ageMs / (1000 * 60 * 60));
                const ageMins = Math.floor((ageMs % (1000 * 60 * 60)) / (1000 * 60));
                const isExpired = ageMs > 24 * 60 * 60 * 1000;
                const isAssigned = !!t.assigned_to;
                const isExpanded = expandedPoolId === t.id;

                return (
                  <Card
                    key={t.id}
                    className={`border shadow-sm ${isExpired ? "border-red-200 bg-red-50/30 dark:border-red-900 dark:bg-red-950/10" : "border-border"}`}
                  >
                    <CardContent className="py-3 px-4">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex-1 min-w-0 space-y-1">
                          {/* Status badges */}
                          <div className="flex items-center gap-2 flex-wrap">
                            {isExpired ? (
                              <Badge className="bg-red-100 text-red-700 border-red-200 text-xs">Expired</Badge>
                            ) : (
                              <Badge className="bg-green-100 text-green-700 border-green-200 text-xs">Active</Badge>
                            )}
                            {isAssigned ? (
                              <Badge className="bg-blue-100 text-blue-700 border-blue-200 text-xs">Assigned</Badge>
                            ) : (
                              <Badge className="bg-orange-100 text-orange-700 border-orange-200 text-xs">Unassigned</Badge>
                            )}
                          </div>

                          {/* Time info */}
                          <div className="flex items-center gap-1.5">
                            <Clock className={`w-3.5 h-3.5 flex-shrink-0 ${isExpired ? "text-red-400" : "text-muted-foreground"}`} />
                            <span className={`text-xs ${isExpired ? "text-red-600 font-medium" : "text-muted-foreground"}`}>
                              Added {ageHrs > 0 ? `${ageHrs}h ${ageMins}m` : `${ageMins}m`} ago
                              {" · "}{createdAt.toLocaleDateString("en-IN", { day: "numeric", month: "short" })} {createdAt.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}
                            </span>
                          </div>

                          {/* Preview of first line */}
                          <p className="text-xs font-mono text-foreground truncate">
                            {t.specific_names.split("\n")[0]}
                          </p>
                        </div>

                        {/* Action buttons */}
                        <div className="flex items-center gap-1 flex-shrink-0">
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => setExpandedPoolId(isExpanded ? null : t.id)}
                            className="h-7 w-7 p-0 text-muted-foreground hover:text-foreground"
                          >
                            {isExpanded ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => deletePoolTask(t.id)}
                            disabled={actionLoading === t.id + "-pool-delete"}
                            className="h-7 w-7 p-0 text-destructive hover:text-destructive hover:bg-destructive/10"
                          >
                            {actionLoading === t.id + "-pool-delete"
                              ? <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              : <Trash2 className="w-3.5 h-3.5" />
                            }
                          </Button>
                        </div>
                      </div>

                      {/* Expanded task details */}
                      {isExpanded && (
                        <div className="mt-3 pt-3 border-t border-border space-y-1">
                          {t.specific_names.split("\n").map((line, i) => {
                            const colonIdx = line.indexOf(":");
                            const label = colonIdx !== -1 ? line.slice(0, colonIdx).trim() : null;
                            const value = colonIdx !== -1 ? line.slice(colonIdx + 1).trim() : line.trim();
                            return value ? (
                              <div key={i} className="flex items-center justify-between gap-2 bg-muted/50 rounded-md px-3 py-1.5">
                                {label && <span className="text-[10px] text-muted-foreground uppercase tracking-wide w-20 flex-shrink-0">{label}</span>}
                                <span className="font-mono text-xs text-foreground font-medium flex-1">{value}</span>
                              </div>
                            ) : null;
                          })}
                          {t.assigned_to && (
                            <p className="text-[10px] text-muted-foreground pt-1">
                              Assigned to user: {t.assigned_to}
                            </p>
                          )}
                        </div>
                      )}
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      )}

      {tab === "review" && (
        <div className="space-y-3">
          {loadingData ? (
            <div className="flex items-center justify-center h-40"><Loader2 className="w-6 h-6 animate-spin text-primary" /></div>
          ) : pendingTasks.length === 0 ? (
            <Card className="border-border shadow-sm">
              <CardContent className="py-12 text-center text-muted-foreground">
                <CheckCircle className="w-10 h-10 mx-auto mb-2 opacity-40" />
                <p>No pending tasks to review.</p>
              </CardContent>
            </Card>
          ) : (
            pendingTasks.map((t) => (
              <Card key={t.id} data-testid={`card-review-${t.id}`} className="border-border shadow-sm">
                <CardContent className="py-4">
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center gap-2">
                        <Badge variant="outline" className="text-xs">Task</Badge>
                        <span className="font-semibold text-sm truncate">{t.specific_names}</span>
                      </div>
                      <p className="text-xs text-muted-foreground"><span className="font-medium">Email:</span> {t.submitted_email}</p>
                      <p className="text-xs text-muted-foreground"><span className="font-medium">Name:</span> {t.submitted_name}</p>
                      <p className="text-xs text-muted-foreground">{new Date(t.created_at).toLocaleString("en-IN")}</p>
                    </div>
                    <div className="flex gap-2 flex-shrink-0">
                      <Button size="sm" data-testid={`button-approve-task-${t.id}`} onClick={() => approveTask(t)} disabled={actionLoading === t.id} className="bg-green-600 hover:bg-green-700 text-white">
                        {actionLoading === t.id ? <Loader2 className="w-3 h-3 animate-spin" /> : <CheckCircle className="w-3 h-3 mr-1" />}
                        Approve
                      </Button>
                      <Button size="sm" variant="destructive" data-testid={`button-reject-task-${t.id}`} onClick={() => rejectTask(t)} disabled={actionLoading === t.id + "-reject"}>
                        {actionLoading === t.id + "-reject" ? <Loader2 className="w-3 h-3 animate-spin" /> : <XCircle className="w-3 h-3 mr-1" />}
                        Reject
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))
          )}
        </div>
      )}

      {tab === "payouts" && (
        <div className="space-y-3">
          {loadingData ? (
            <div className="flex items-center justify-center h-40"><Loader2 className="w-6 h-6 animate-spin text-primary" /></div>
          ) : pendingWithdrawals.length === 0 ? (
            <Card className="border-border shadow-sm">
              <CardContent className="py-12 text-center text-muted-foreground">
                <Banknote className="w-10 h-10 mx-auto mb-2 opacity-40" />
                <p>No pending withdrawal requests.</p>
              </CardContent>
            </Card>
          ) : (
            pendingWithdrawals.map((w) => (
              <Card key={w.id} data-testid={`card-withdrawal-${w.id}`} className="border-border shadow-sm">
                <CardContent className="py-4">
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-lg text-primary">₹{w.amount_in_rs}</span>
                        <Badge variant="outline" className="text-xs">Pending</Badge>
                      </div>
                      <p className="text-xs text-muted-foreground"><span className="font-medium">UPI:</span> {w.upi_id}</p>
                      <p className="text-xs text-muted-foreground">{new Date(w.created_at).toLocaleString("en-IN")}</p>
                    </div>
                    <div className="flex gap-2 flex-shrink-0">
                      <Button size="sm" data-testid={`button-approve-withdrawal-${w.id}`} onClick={() => approveWithdrawal(w)} disabled={actionLoading === w.id} className="bg-green-600 hover:bg-green-700 text-white">
                        {actionLoading === w.id ? <Loader2 className="w-3 h-3 animate-spin" /> : <CheckCircle className="w-3 h-3 mr-1" />}
                        Approve & Pay
                      </Button>
                      <Button size="sm" variant="destructive" data-testid={`button-reject-withdrawal-${w.id}`} onClick={() => rejectWithdrawal(w)} disabled={actionLoading === w.id + "-reject"}>
                        {actionLoading === w.id + "-reject" ? <Loader2 className="w-3 h-3 animate-spin" /> : <XCircle className="w-3 h-3 mr-1" />}
                        Reject
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))
          )}
        </div>
      )}

      {tab === "announcements" && (
        <div className="space-y-4">
          {/* Compose */}
          <Card className="border-border shadow-sm">
            <CardHeader className="pb-3">
              <CardTitle className="text-base flex items-center gap-2">
                <Megaphone className="w-4 h-4 text-primary" />
                Post New Announcement
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="space-y-1.5">
                <Label htmlFor="announcement-message">Message</Label>
                <Textarea
                  id="announcement-message"
                  data-testid="textarea-announcement"
                  placeholder="e.g. New tasks added! Check the dashboard now."
                  value={newMessage}
                  onChange={(e) => setNewMessage(e.target.value)}
                  rows={3}
                />
                <p className="text-xs text-muted-foreground">{newMessage.length} characters</p>
              </div>
              <Button
                onClick={postAnnouncement}
                disabled={postingAnnouncement || !newMessage.trim()}
                data-testid="button-post-announcement"
              >
                {postingAnnouncement ? (
                  <><Loader2 className="w-4 h-4 mr-2 animate-spin" />Posting...</>
                ) : (
                  <><Megaphone className="w-4 h-4 mr-2" />Post to All Users</>
                )}
              </Button>
            </CardContent>
          </Card>

          {/* Existing announcements */}
          <div className="space-y-2">
            <p className="text-sm font-medium text-muted-foreground px-1">
              All Announcements ({announcements.length})
            </p>
            {loadingData ? (
              <div className="flex items-center justify-center h-32"><Loader2 className="w-6 h-6 animate-spin text-primary" /></div>
            ) : announcements.length === 0 ? (
              <Card className="border-border shadow-sm">
                <CardContent className="py-10 text-center text-muted-foreground">
                  <Megaphone className="w-8 h-8 mx-auto mb-2 opacity-40" />
                  <p className="text-sm">No announcements yet.</p>
                </CardContent>
              </Card>
            ) : (
              announcements.map((ann) => (
                <Card
                  key={ann.id}
                  data-testid={`card-announcement-${ann.id}`}
                  className={`border shadow-sm transition-opacity ${ann.is_active ? "border-border opacity-100" : "border-border opacity-50"}`}
                >
                  <CardContent className="py-3 px-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex-1 min-w-0 space-y-1">
                        <p className="text-sm text-foreground">{ann.message}</p>
                        <div className="flex items-center gap-2">
                          <p className="text-xs text-muted-foreground">
                            {new Date(ann.created_at).toLocaleString("en-IN")}
                          </p>
                          <Badge
                            className={ann.is_active
                              ? "bg-green-100 text-green-700 border-green-200 text-xs py-0"
                              : "bg-muted text-muted-foreground border-border text-xs py-0"
                            }
                          >
                            {ann.is_active ? "Visible" : "Hidden"}
                          </Badge>
                        </div>
                      </div>
                      <div className="flex gap-1.5 flex-shrink-0">
                        <Button
                          size="sm"
                          variant="outline"
                          data-testid={`button-toggle-announcement-${ann.id}`}
                          onClick={() => toggleAnnouncement(ann)}
                          disabled={actionLoading === ann.id}
                          className="text-xs h-7 px-2"
                        >
                          {actionLoading === ann.id
                            ? <Loader2 className="w-3 h-3 animate-spin" />
                            : ann.is_active ? "Hide" : "Show"
                          }
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          data-testid={`button-delete-announcement-${ann.id}`}
                          onClick={() => deleteAnnouncement(ann.id)}
                          disabled={actionLoading === ann.id + "-delete"}
                          className="text-destructive hover:text-destructive hover:bg-destructive/10 h-7 w-7 p-0"
                        >
                          {actionLoading === ann.id + "-delete"
                            ? <Loader2 className="w-3 h-3 animate-spin" />
                            : <Trash2 className="w-3 h-3" />
                          }
                        </Button>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))
            )}
          </div>
        </div>
      )}

      {tab === "users" && (
        <div className="space-y-3">
          {/* Search bar */}
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input
              placeholder="Search by email…"
              value={userSearch}
              onChange={(e) => setUserSearch(e.target.value)}
              className="pl-9"
            />
          </div>

          {loadingUsers ? (
            <div className="flex items-center justify-center h-40">
              <Loader2 className="w-6 h-6 animate-spin text-primary" />
            </div>
          ) : allUsers.length === 0 ? (
            <Card className="border-border shadow-sm">
              <CardContent className="py-12 text-center text-muted-foreground">
                <Users className="w-10 h-10 mx-auto mb-2 opacity-40" />
                <p>No users registered yet.</p>
              </CardContent>
            </Card>
          ) : (() => {
            const filtered = allUsers.filter((u) =>
              u.email.toLowerCase().includes(userSearch.toLowerCase())
            );
            return filtered.length === 0 ? (
              <Card className="border-border shadow-sm">
                <CardContent className="py-10 text-center text-muted-foreground">
                  <Search className="w-8 h-8 mx-auto mb-2 opacity-40" />
                  <p className="text-sm">No users match "{userSearch}".</p>
                </CardContent>
              </Card>
            ) : (
              <>
                <p className="text-xs text-muted-foreground px-1">
                  {filtered.length} of {allUsers.length} user{allUsers.length !== 1 ? "s" : ""}
                </p>
                <div className="space-y-2">
                  {filtered.map((u, idx) => (
                    <Card key={u.id} className="border-border shadow-sm">
                      <CardContent className="py-3 px-4">
                        <div className="flex items-center justify-between gap-3 flex-wrap">
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0">
                              <span className="text-xs font-bold text-primary">
                                {allUsers.indexOf(u) + 1}
                              </span>
                            </div>
                            <div className="min-w-0">
                              <p className="text-sm font-medium text-foreground truncate">{u.email}</p>
                              <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                                <span className="text-xs text-muted-foreground">
                                  Joined {u.joinedAt ? new Date(u.joinedAt).toLocaleDateString("en-IN") : "—"}
                                </span>
                                {u.referral_code && (
                                  <span className="text-xs text-muted-foreground font-mono">
                                    Ref: {u.referral_code}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                          <div className="flex items-center gap-3 flex-shrink-0">
                            <div className="text-center">
                              <p className="text-xs text-muted-foreground">Balance</p>
                              <p className="text-sm font-bold text-primary">₹{u.balance_rs}</p>
                            </div>
                            <div className="text-center">
                              <p className="text-xs text-muted-foreground">Tasks</p>
                              <p className="text-sm font-bold text-green-600">{u.approvedTasks}</p>
                            </div>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              </>
            );
          })()}
        </div>
      )}
    </div>
  );
}
