import { useState, useEffect, useCallback } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/lib/supabase";
import type { Profile, UserTask, Withdrawal } from "@/lib/supabase";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  User, Wallet, IndianRupee, Gift, Copy, Check,
  Loader2, Save, ClipboardList, ArrowDownToLine, History,
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";

type Tab = "profile" | "history";

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

function StatusBadge({ status }: { status: string }) {
  if (status === "Approved") return <Badge className="bg-green-100 text-green-700 border-green-200 text-xs">Approved</Badge>;
  if (status === "Rejected") return <Badge className="bg-red-100 text-red-700 border-red-200 text-xs">Rejected</Badge>;
  return <Badge className="bg-orange-100 text-orange-700 border-orange-200 text-xs">Pending</Badge>;
}

export default function ProfilePage() {
  const { user } = useAuth();
  const { toast } = useToast();

  const [tab, setTab] = useState<Tab>("profile");
  const [profile, setProfile] = useState<Profile | null>(null);
  const [tasks, setTasks] = useState<UserTask[]>([]);
  const [withdrawals, setWithdrawals] = useState<Withdrawal[]>([]);
  const [loading, setLoading] = useState(true);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyLoaded, setHistoryLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [fullName, setFullName] = useState("");
  const [upiId, setUpiId] = useState("");
  const [copied, setCopied] = useState(false);

  const loadProfile = useCallback(async () => {
    if (!user) return;
    const { data } = await supabase.from("profiles").select("*").eq("id", user.id).single();
    if (data) {
      const p = data as Profile;
      setProfile(p);
      setFullName(p.full_name || "");
      setUpiId(p.upi_id || "");
    }
    setLoading(false);
  }, [user]);

  const loadHistory = useCallback(async () => {
    if (!user || historyLoaded) return;
    setHistoryLoading(true);
    const [tasksRes, withdrawalsRes] = await Promise.all([
      supabase.from("user_tasks").select("*").eq("user_id", user.id).order("created_at", { ascending: false }),
      supabase.from("withdrawals").select("*").eq("user_id", user.id).order("created_at", { ascending: false }),
    ]);
    if (tasksRes.data) setTasks(tasksRes.data as UserTask[]);
    if (withdrawalsRes.data) setWithdrawals(withdrawalsRes.data as Withdrawal[]);
    setHistoryLoading(false);
    setHistoryLoaded(true);
  }, [user, historyLoaded]);

  useEffect(() => { loadProfile(); }, [loadProfile]);

  useEffect(() => {
    if (tab === "history") loadHistory();
  }, [tab, loadHistory]);

  const handleSave = async () => {
    if (!user) return;
    setSaving(true);
    const { error } = await supabase
      .from("profiles")
      .update({ full_name: fullName.trim() || null, upi_id: upiId.trim() || null })
      .eq("id", user.id);
    setSaving(false);
    if (error) {
      toast({ title: "Error", description: error.message, variant: "destructive" });
    } else {
      toast({ title: "Profile saved!", description: "Your details have been updated." });
      loadProfile();
    }
  };

  const copyReferral = () => {
    if (!profile?.referral_code) return;
    const base = window.location.origin + window.location.pathname.replace(/\/$/, "");
    navigator.clipboard.writeText(`${base}?ref=${profile.referral_code}`);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="w-7 h-7 animate-spin text-primary" />
      </div>
    );
  }

  const totalEarned = tasks.filter(t => t.status === "Approved").length * 10;
  const totalWithdrawn = withdrawals.filter(w => w.status === "Approved").reduce((s, w) => s + w.amount_in_rs, 0);

  return (
    <div className="space-y-5 max-w-lg mx-auto">
      <div>
        <h1 className="text-2xl font-bold text-foreground flex items-center gap-2">
          <User className="w-6 h-6 text-primary" />
          My Profile
        </h1>
        <p className="text-muted-foreground text-sm mt-0.5">Manage your details and view your history.</p>
      </div>

      {/* Balance snapshot */}
      <div className="grid grid-cols-2 gap-3">
        <Card className="border-green-200 bg-green-50/60 shadow-sm">
          <CardContent className="py-4 px-4 flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-green-100 flex items-center justify-center flex-shrink-0">
              <IndianRupee className="w-4 h-4 text-green-600" />
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Balance</p>
              <p className="text-xl font-bold text-green-700">₹{profile?.balance_rs ?? 0}</p>
            </div>
          </CardContent>
        </Card>
        <Card className="border-border shadow-sm">
          <CardContent className="py-4 px-4 flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-primary/10 flex items-center justify-center flex-shrink-0">
              <Wallet className="w-4 h-4 text-primary" />
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Account</p>
              <p className="text-sm font-medium text-foreground truncate max-w-[110px]">{profile?.email}</p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 bg-muted rounded-xl p-1">
        {([
          { id: "profile", label: "Profile", icon: User },
          { id: "history", label: "History", icon: History },
        ] as { id: Tab; label: string; icon: typeof User }[]).map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            className={`flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg text-sm font-medium transition-all ${
              tab === id
                ? "bg-card text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <Icon className="w-4 h-4" />
            {label}
          </button>
        ))}
      </div>

      {/* Profile tab */}
      {tab === "profile" && (
        <>
          <Card className="shadow-sm border-border">
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Personal Details</CardTitle>
              <CardDescription>These are saved to your account and used across the app.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="profile-name">Full Name</Label>
                <div className="relative">
                  <User className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <Input
                    id="profile-name"
                    placeholder="Your full name"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="pl-9"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="profile-upi">UPI ID</Label>
                <div className="relative">
                  <Wallet className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <Input
                    id="profile-upi"
                    placeholder="yourname@upi"
                    value={upiId}
                    onChange={(e) => setUpiId(e.target.value)}
                    className="pl-9"
                  />
                </div>
                <p className="text-xs text-muted-foreground">Saved here so withdrawals are pre-filled automatically.</p>
              </div>

              <Button onClick={handleSave} disabled={saving} className="w-full">
                {saving ? (
                  <><Loader2 className="w-4 h-4 mr-2 animate-spin" />Saving...</>
                ) : (
                  <><Save className="w-4 h-4 mr-2" />Save Changes</>
                )}
              </Button>
            </CardContent>
          </Card>

          {profile?.referral_code && (
            <Card className="shadow-sm border-border">
              <CardHeader className="pb-3">
                <CardTitle className="text-base flex items-center gap-2">
                  <Gift className="w-4 h-4 text-primary" />
                  Referral Link
                </CardTitle>
                <CardDescription>Share this link — earn ₹5 when a friend's first withdrawal is approved.</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="flex items-center gap-2">
                  <div className="flex-1 bg-muted rounded-lg px-3 py-2 text-xs text-muted-foreground font-mono truncate">
                    {`${window.location.origin}${window.location.pathname.replace(/\/$/, "")}?ref=${profile.referral_code}`}
                  </div>
                  <Button size="sm" variant="outline" onClick={copyReferral} className="flex-shrink-0">
                    {copied ? <Check className="w-4 h-4 text-green-600" /> : <Copy className="w-4 h-4" />}
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}
        </>
      )}

      {/* History tab */}
      {tab === "history" && (
        <div className="space-y-4">
          {historyLoading ? (
            <div className="flex items-center justify-center py-16">
              <Loader2 className="w-6 h-6 animate-spin text-primary" />
            </div>
          ) : (
            <>
              {/* Summary */}
              <div className="grid grid-cols-2 gap-3">
                <Card className="border-border shadow-sm">
                  <CardContent className="py-3 px-4 flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-lg bg-blue-100 flex items-center justify-center flex-shrink-0">
                      <ClipboardList className="w-4 h-4 text-blue-600" />
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground">Total Earned</p>
                      <p className="text-base font-bold text-foreground">₹{totalEarned}</p>
                    </div>
                  </CardContent>
                </Card>
                <Card className="border-border shadow-sm">
                  <CardContent className="py-3 px-4 flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-lg bg-purple-100 flex items-center justify-center flex-shrink-0">
                      <ArrowDownToLine className="w-4 h-4 text-purple-600" />
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground">Total Withdrawn</p>
                      <p className="text-base font-bold text-foreground">₹{totalWithdrawn}</p>
                    </div>
                  </CardContent>
                </Card>
              </div>

              {/* Tasks */}
              <Card className="shadow-sm border-border">
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm flex items-center gap-2">
                    <ClipboardList className="w-4 h-4 text-blue-600" />
                    Task Submissions ({tasks.length})
                  </CardTitle>
                </CardHeader>
                <CardContent className="pt-0">
                  {tasks.length === 0 ? (
                    <p className="text-sm text-muted-foreground py-4 text-center">No tasks submitted yet.</p>
                  ) : (
                    <div className="divide-y divide-border">
                      {tasks.map((t) => (
                        <div key={t.id} className="py-3 flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-xs font-medium text-foreground truncate">{t.submitted_email || t.submitted_name || "Task"}</p>
                            <p className="text-xs text-muted-foreground mt-0.5">{formatDate(t.created_at)}</p>
                          </div>
                          <div className="flex items-center gap-2 flex-shrink-0">
                            {t.status === "Approved" && (
                              <span className="text-xs font-semibold text-green-600">+₹10</span>
                            )}
                            <StatusBadge status={t.status} />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* Withdrawals */}
              <Card className="shadow-sm border-border">
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm flex items-center gap-2">
                    <ArrowDownToLine className="w-4 h-4 text-purple-600" />
                    Withdrawals ({withdrawals.length})
                  </CardTitle>
                </CardHeader>
                <CardContent className="pt-0">
                  {withdrawals.length === 0 ? (
                    <p className="text-sm text-muted-foreground py-4 text-center">No withdrawals yet.</p>
                  ) : (
                    <div className="divide-y divide-border">
                      {withdrawals.map((w) => (
                        <div key={w.id} className="py-3 flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-xs font-medium text-foreground truncate">{w.upi_id}</p>
                            <p className="text-xs text-muted-foreground mt-0.5">{formatDate(w.created_at)}</p>
                          </div>
                          <div className="flex items-center gap-2 flex-shrink-0">
                            <span className={`text-xs font-semibold ${w.status === "Approved" ? "text-purple-600" : "text-muted-foreground"}`}>
                              ₹{w.amount_in_rs}
                            </span>
                            <StatusBadge status={w.status} />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            </>
          )}
        </div>
      )}
    </div>
  );
}
