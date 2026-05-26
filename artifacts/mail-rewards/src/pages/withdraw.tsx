import { useState, useEffect, useCallback } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/lib/supabase";
import type { Withdrawal, Profile } from "@/lib/supabase";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Loader2, IndianRupee, Wallet, AlertCircle, Clock } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

const MIN_WITHDRAWAL = 50;

function StatusBadge({ status }: { status: string }) {
  if (status === "Approved") return <Badge className="bg-green-100 text-green-700 border-green-200">Approved</Badge>;
  if (status === "Rejected") return <Badge className="bg-red-100 text-red-700 border-red-200">Rejected</Badge>;
  return <Badge className="bg-orange-100 text-orange-700 border-orange-200">Pending</Badge>;
}

export default function WithdrawPage() {
  const { user } = useAuth();
  const { toast } = useToast();

  const [profile, setProfile] = useState<Profile | null>(null);
  const [withdrawals, setWithdrawals] = useState<Withdrawal[]>([]);
  const [loading, setLoading] = useState(true);
  const [upiId, setUpiId] = useState("");
  const [amount, setAmount] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const loadData = useCallback(async () => {
    if (!user) return;
    const [profileRes, withdrawalsRes] = await Promise.all([
      supabase.from("profiles").select("*").eq("id", user.id).single(),
      supabase.from("withdrawals").select("*").eq("user_id", user.id).order("created_at", { ascending: false }),
    ]);
    if (profileRes.data) {
      const p = profileRes.data as Profile;
      setProfile(p);
      if (p.upi_id) setUpiId(p.upi_id);
    }
    if (withdrawalsRes.data) setWithdrawals(withdrawalsRes.data as Withdrawal[]);
    setLoading(false);
  }, [user]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleWithdraw = async () => {
    if (!user || !profile) return;
    const amt = parseFloat(amount);
    if (isNaN(amt) || amt < MIN_WITHDRAWAL) {
      toast({ title: "Invalid amount", description: `Minimum withdrawal is ₹${MIN_WITHDRAWAL}.`, variant: "destructive" });
      return;
    }
    if (amt > profile.balance_rs) {
      toast({ title: "Insufficient balance", description: "You don't have enough balance.", variant: "destructive" });
      return;
    }
    if (!upiId.trim()) {
      toast({ title: "UPI ID required", description: "Please enter your UPI ID.", variant: "destructive" });
      return;
    }
    setSubmitting(true);

    const newBalance = profile.balance_rs - amt;
    const [, insertRes] = await Promise.all([
      supabase.from("profiles").update({ balance_rs: newBalance }).eq("id", user.id),
      supabase.from("withdrawals").insert({
        user_id: user.id,
        upi_id: upiId.trim(),
        amount_in_rs: amt,
        status: "Pending",
      }),
    ]);

    if (insertRes.error) {
      await supabase.from("profiles").update({ balance_rs: profile.balance_rs }).eq("id", user.id);
      toast({ title: "Error", description: "Failed to submit withdrawal.", variant: "destructive" });
      setSubmitting(false);
      return;
    }

    setProfile({ ...profile, balance_rs: newBalance });
    setUpiId("");
    setAmount("");
    setSubmitting(false);
    toast({ title: "Withdrawal requested!", description: "Your payout is pending admin review." });
    loadData();
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  const balance = profile?.balance_rs ?? 0;
  const canWithdraw = balance >= MIN_WITHDRAWAL;

  return (
    <div className="space-y-6 max-w-xl mx-auto">
      <div>
        <h1 className="text-2xl font-bold text-foreground">Withdraw</h1>
        <p className="text-muted-foreground text-sm">Redeem your earnings via UPI</p>
      </div>

      <Card className="border-border shadow-sm">
        <CardContent className="pt-6">
          <div className="flex items-center justify-between mb-6">
            <div>
              <p className="text-sm text-muted-foreground">Available Balance</p>
              <div className="flex items-baseline gap-1 mt-0.5">
                <IndianRupee className="w-5 h-5 text-primary mb-0.5" />
                <span className="text-4xl font-bold text-primary" data-testid="text-balance">{balance}</span>
              </div>
            </div>
            <div className="w-14 h-14 bg-primary/10 rounded-2xl flex items-center justify-center">
              <Wallet className="w-7 h-7 text-primary" />
            </div>
          </div>

          {!canWithdraw && (
            <div className="flex items-start gap-2.5 p-3 bg-orange-50 dark:bg-orange-950/20 border border-orange-200 dark:border-orange-800 rounded-lg mb-4">
              <AlertCircle className="w-4 h-4 text-orange-500 mt-0.5 flex-shrink-0" />
              <p className="text-sm text-orange-700 dark:text-orange-400">
                You need at least ₹{MIN_WITHDRAWAL} to withdraw. You need ₹{MIN_WITHDRAWAL - balance} more.
              </p>
            </div>
          )}

          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="upi-id">UPI ID</Label>
              <Input
                id="upi-id"
                data-testid="input-upi-id"
                placeholder="yourname@upi"
                value={upiId}
                onChange={(e) => setUpiId(e.target.value)}
                disabled={!canWithdraw}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="amount">Amount (₹)</Label>
              <Input
                id="amount"
                data-testid="input-amount"
                type="number"
                placeholder={`Min ₹${MIN_WITHDRAWAL}`}
                min={MIN_WITHDRAWAL}
                max={balance}
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                disabled={!canWithdraw}
              />
            </div>
            <Button
              onClick={handleWithdraw}
              disabled={!canWithdraw || submitting}
              data-testid="button-request-payout"
              className="w-full"
            >
              {submitting ? (
                <><Loader2 className="w-4 h-4 mr-2 animate-spin" />Processing...</>
              ) : (
                <>
                  <IndianRupee className="w-4 h-4 mr-1" />
                  Request Payout
                </>
              )}
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card className="border-border shadow-sm">
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <Clock className="w-4 h-4 text-primary" />
            Payment History
          </CardTitle>
          <CardDescription>Your past and pending withdrawal requests</CardDescription>
        </CardHeader>
        <CardContent>
          {withdrawals.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              <Wallet className="w-8 h-8 mx-auto mb-2 opacity-40" />
              <p className="text-sm">No withdrawals yet.</p>
            </div>
          ) : (
            <div className="space-y-2">
              {withdrawals.map((w) => (
                <div
                  key={w.id}
                  data-testid={`card-withdrawal-${w.id}`}
                  className="flex items-center justify-between p-3 rounded-lg border border-border hover:bg-muted/30 transition-colors"
                >
                  <div>
                    <p className="font-medium text-sm text-foreground">₹{w.amount_in_rs}</p>
                    <p className="text-xs text-muted-foreground">{w.upi_id}</p>
                    <p className="text-xs text-muted-foreground">
                      {new Date(w.created_at).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}
                    </p>
                  </div>
                  <StatusBadge status={w.status} />
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
