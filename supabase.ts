import { createClient } from '@supabase/supabase-js';

type Database = {
  public: {
    Tables: {
      readings: {
        Row: {
          id: number;
          device_id: string;
          value: number;
          created_at: string;
        };
        Insert: {
          id?: number;
          device_id: string;
          value: number;
          created_at?: string;
        };
        Update: {
          id?: number;
          device_id?: string;
          value?: number;
          created_at?: string;
        };
        Relationships: [];
      };
      dashboard_presence: {
        Row: {
          user_id: string;
          email: string;
          last_seen: string;
        };
        Insert: {
          user_id: string;
          email: string;
          last_seen?: string;
        };
        Update: {
          user_id?: string;
          email?: string;
          last_seen?: string;
        };
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: Record<string, never>;
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
};

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

export const supabase = supabaseUrl && supabaseAnonKey
  ? createClient<Database>(supabaseUrl, supabaseAnonKey)
  : null;
