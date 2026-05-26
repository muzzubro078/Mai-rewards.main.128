import { useState, useEffect } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/lib/supabase";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Loader2, Trophy, Medal, Crown, IndianRupee, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";

type LeaderboardEntry = {
  user_id: string;
  email: string;
  full_name: string | null;
  approved_tasks: number;
  task_earnings: number;
  referral_earnings: number;
  total_earned: number;
};

function maskEmail(email: string): string {
  const [local, domain] = email.split("@");
  if (!domain) return email;
  const visible = local.length <= 2 ? local[0] : local.slice(0, 2);
  return `${visible}***@${domain}`;
}

function RankIcon({ rank }: { rank: number }) {
  if (rank === 1)
    return (
      <div className="w-8 h-8 rounded-full bg-yellow-100 dark:bg-yellow-900/40 flex items-center justify-center flex-shrink-0">
        <Crown className="w-4 h-4 text-yellow-500" />
      </div>
    );
  if (rank === 2)
    return (
      <div className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center flex-shrink-0">
        <Medal className="w-4 h-4 text-slate-400" />
      </div>
    );
  if (rank === 3)
    return (
      <div className="w-8 h-8 rounded-full bg-orange-100 dark:bg-orange-900/40 flex items-center justify-center flex-shrink-0">
        <Medal className="w-4 h-4 text-orange-400" />
      </div>
    );
  return (
    <div className="w-8 h-8 rounded-full bg-muted flex items-center justify-center flex-shrink-0">
      <span className="text-xs font-bold text-muted-foreground">{rank}</span>
    </div>
  );
}

export default function LeaderboardPage() {
  const { user } = useAuth();
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [myRank, setMyRank] = useState<number | null>(null);

  const loadLeaderboard = async () => {
    setLoading(true);

    // Fetch all approved tasks grouped by user
    const { data: tasks } = await supabase
      .from("user_tasks")
      .select("user_id")
      .eq("status", "Approved");

    // Fetch all profiles
    const { data: profiles } = await supabase
      .from("profiles")
      .select("id, email, full_name, referred_by, referral_rewarded");

    if (!tasks || !profiles) {
      setLoading(false);
      return;
    }

    // Count approved tasks per user
    const taskCount: Record<string, number> = {};
    for (const t of tasks) {
      taskCount[t.user_id] = (taskCount[t.user_id] ?? 0) + 1;
    }

    // Count referral earnings per referrer:
    // each profile where referred_by = X and referral_rewarded = true means X earned ₹5
    const referralCount: Record<string, number> = {};
    for (const p of profiles) {
      if (p.referred_by && p.referral_rewarded) {
        referralCount[p.referred_by] = (referralCount[p.referred_by] ?? 0) + 1;
      }
    }

    // Build leaderboard — only include users who have at least 1 approved task or referral earning
    const profileEmailMap: Record<string, string> = {};
    const profileNameMap: Record<string, string | null> = {};
    for (const p of profiles) {
      profileEmailMap[p.id] = p.email ?? p.id;
      profileNameMap[p.id] = p.full_name ?? null;
    }

    const allUserIds = new Set([
      ...Object.keys(taskCount),
      ...Object.keys(referralCount),
    ]);

    const board: LeaderboardEntry[] = [];
    for (const uid of allUserIds) {
      const approved = taskCount[uid] ?? 0;
      const refs = referralCount[uid] ?? 0;
      const taskEarnings = approved * 10;
      const refEarnings = refs * 5;
      board.push({
        user_id: uid,
        email: profileEmailMap[uid] ?? "Unknown",
        full_name: profileNameMap[uid] ?? null,
        approved_tasks: approved,
        task_earnings: taskEarnings,
        referral_earnings: refEarnings,
        total_earned: taskEarnings + refEarnings,
      });
    }

    board.sort((a, b) => b.total_earned - a.total_earned || b.approved_tasks - a.approved_tasks);

    setEntries(board);

    const rank = board.findIndex((e) => e.user_id === user?.id);
    setMyRank(rank >= 0 ? rank + 1 : null);

    setLoading(false);
  };

  useEffect(() => {
    loadLeaderboard();
  }, []);

  const myEntry = entries.find((e) => e.user_id === user?.id);

  return (
    <div className="space-y-6 max-w-2xl mx-auto">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-foreground flex items-center gap-2">
            <Trophy className="w-6 h-6 text-yellow-500" />
            Leaderboard
          </h1>
          <p className="text-muted-foreground text-sm mt-0.5">Top earners ranked by total approved earnings</p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={loadLeaderboard}
          disabled={loading}
          data-testid="button-refresh-leaderboard"
        >
          <RefreshCw className={`w-4 h-4 mr-1.5 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </Button>
      </div>

      {/* My rank summary card */}
      {myEntry && myRank !== null && (
        <Card className="border-primary/30 bg-primary/5 shadow-sm">
          <CardContent className="py-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <RankIcon rank={myRank} />
                <div>
                  <p className="text-xs text-muted-foreground">Your ranking</p>
                  <p className="font-bold text-foreground">
                    #{myRank}{" "}
                    <span className="font-normal text-sm text-muted-foreground">of {entries.length}</span>
                  </p>
                </div>
              </div>
              <div className="text-right">
                <p className="text-xs text-muted-foreground">Total earned</p>
                <div className="flex items-center justify-end gap-0.5">
                  <IndianRupee className="w-4 h-4 text-primary" />
                  <span className="font-bold text-xl text-primary" data-testid="text-my-total-earned">
                    {myEntry.total_earned}
                  </span>
                </div>
              </div>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <div className="bg-background/60 rounded-lg px-3 py-2 text-center">
                <p className="text-lg font-bold text-foreground">{myEntry.approved_tasks}</p>
                <p className="text-xs text-muted-foreground">Approved tasks</p>
              </div>
              <div className="bg-background/60 rounded-lg px-3 py-2 text-center">
                <p className="text-lg font-bold text-foreground">₹{myEntry.referral_earnings}</p>
                <p className="text-xs text-muted-foreground">Referral bonus</p>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Leaderboard list */}
      <Card className="border-border shadow-sm">
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <Trophy className="w-4 h-4 text-primary" />
            Top Earners
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {loading ? (
            <div className="flex items-center justify-center h-48">
              <Loader2 className="w-6 h-6 animate-spin text-primary" />
            </div>
          ) : entries.length === 0 ? (
            <div className="text-center py-12 text-muted-foreground px-4">
              <Trophy className="w-10 h-10 mx-auto mb-2 opacity-30" />
              <p className="font-medium">No earners yet</p>
              <p className="text-sm mt-1">Be the first to complete a task and get approved!</p>
            </div>
          ) : (
            <div className="divide-y divide-border">
              {entries.map((entry, idx) => {
                const rank = idx + 1;
                const isMe = entry.user_id === user?.id;
                return (
                  <div
                    key={entry.user_id}
                    data-testid={`row-leaderboard-${idx}`}
                    className={`flex items-center gap-3 px-4 py-3 transition-colors ${
                      isMe
                        ? "bg-primary/5 border-l-2 border-primary"
                        : "hover:bg-muted/30"
                    }`}
                  >
                    <RankIcon rank={rank} />

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="text-sm font-medium text-foreground truncate">
                          {entry.full_name || maskEmail(entry.email)}
                        </p>
                        {isMe && (
                          <Badge className="bg-primary/10 text-primary border-primary/20 text-xs py-0">
                            You
                          </Badge>
                        )}
                      </div>
                      <div className="flex items-center gap-3 mt-0.5">
                        <span className="text-xs text-muted-foreground">
                          {entry.approved_tasks} task{entry.approved_tasks !== 1 ? "s" : ""} · ₹{entry.task_earnings}
                        </span>
                        {entry.referral_earnings > 0 && (
                          <span className="text-xs text-green-600 dark:text-green-400">
                            +₹{entry.referral_earnings} referral
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-0.5 flex-shrink-0">
                      <IndianRupee className="w-3.5 h-3.5 text-primary" />
                      <span className="font-bold text-primary text-base" data-testid={`text-earning-${idx}`}>
                        {entry.total_earned}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      <p className="text-center text-xs text-muted-foreground pb-2">
        Earnings = approved tasks (₹10 each) + referral bonuses (₹5 each). Updated on refresh.
      </p>
    </div>
  );
}
