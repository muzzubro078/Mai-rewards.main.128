import { createClient } from "@supabase/supabase-js";

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string;

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error("Missing Supabase environment variables");
}

export const supabase = createClient(supabaseUrl, supabaseAnonKey);

export type TaskPool = {
  id: string;
  specific_names: string;
  created_at: string;
  assigned_to: string | null;
  assigned_at: string | null;
};

export type UserTask = {
  id: string;
  user_id: string;
  specific_names: string;
  submitted_email: string;
  submitted_name: string;
  status: "Pending" | "Approved" | "Rejected";
  created_at: string;
};

export type Withdrawal = {
  id: string;
  user_id: string;
  upi_id: string;
  amount_in_rs: number;
  status: "Pending" | "Approved" | "Rejected";
  created_at: string;
};

export type Profile = {
  id: string;
  balance_rs: number;
  email: string;
  full_name: string | null;
  upi_id: string | null;
  referral_code: string | null;
  referred_by: string | null;
  referral_rewarded: boolean;
};

export type Announcement = {
  id: string;
  message: string;
  is_active: boolean;
  created_at: string;
};
