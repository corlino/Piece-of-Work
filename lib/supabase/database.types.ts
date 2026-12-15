export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      ai_analyses: {
        Row: {
          created_at: string
          id: string
          input_hash: string
          job_id: string | null
          model: string
          provider: Database["public"]["Enums"]["ai_provider"]
          result: Json
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          input_hash: string
          job_id?: string | null
          model: string
          provider: Database["public"]["Enums"]["ai_provider"]
          result: Json
          user_id?: string
        }
        Update: {
          created_at?: string
          id?: string
          input_hash?: string
          job_id?: string | null
          model?: string
          provider?: Database["public"]["Enums"]["ai_provider"]
          result?: Json
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_analyses_job_id_user_id_fkey"
            columns: ["job_id", "user_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      ai_critiques: {
        Row: {
          analysis_id: string | null
          created_at: string
          id: string
          model: string
          provider: Database["public"]["Enums"]["ai_provider"]
          result: Json
          resume_version_id: string
          user_id: string
        }
        Insert: {
          analysis_id?: string | null
          created_at?: string
          id?: string
          model: string
          provider: Database["public"]["Enums"]["ai_provider"]
          result: Json
          resume_version_id: string
          user_id?: string
        }
        Update: {
          analysis_id?: string | null
          created_at?: string
          id?: string
          model?: string
          provider?: Database["public"]["Enums"]["ai_provider"]
          result?: Json
          resume_version_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_critiques_analysis_id_user_id_fkey"
            columns: ["analysis_id", "user_id"]
            isOneToOne: false
            referencedRelation: "ai_analyses"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "ai_critiques_resume_version_id_user_id_fkey"
            columns: ["resume_version_id", "user_id"]
            isOneToOne: false
            referencedRelation: "resume_versions"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      ai_requests: {
        Row: {
          created_at: string
          id: number
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: never
          user_id?: string
        }
        Update: {
          created_at?: string
          id?: never
          user_id?: string
        }
        Relationships: []
      }
      ai_usage: {
        Row: {
          calls: number
          day: string
          exhausted_at: string | null
          provider: Database["public"]["Enums"]["ai_provider"]
          tokens: number
          updated_at: string
          user_id: string
        }
        Insert: {
          calls?: number
          day: string
          exhausted_at?: string | null
          provider: Database["public"]["Enums"]["ai_provider"]
          tokens?: number
          updated_at?: string
          user_id?: string
        }
        Update: {
          calls?: number
          day?: string
          exhausted_at?: string | null
          provider?: Database["public"]["Enums"]["ai_provider"]
          tokens?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      cover_letter_critiques: {
        Row: {
          analysis_id: string | null
          created_at: string
          id: string
          letter_version_id: string
          model: string
          provider: Database["public"]["Enums"]["ai_provider"]
          result: Json
          user_id: string
        }
        Insert: {
          analysis_id?: string | null
          created_at?: string
          id?: string
          letter_version_id: string
          model: string
          provider: Database["public"]["Enums"]["ai_provider"]
          result: Json
          user_id?: string
        }
        Update: {
          analysis_id?: string | null
          created_at?: string
          id?: string
          letter_version_id?: string
          model?: string
          provider?: Database["public"]["Enums"]["ai_provider"]
          result?: Json
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "cover_letter_critiques_analysis_id_user_id_fkey"
            columns: ["analysis_id", "user_id"]
            isOneToOne: false
            referencedRelation: "ai_analyses"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "cover_letter_critiques_letter_version_id_user_id_fkey"
            columns: ["letter_version_id", "user_id"]
            isOneToOne: false
            referencedRelation: "cover_letter_versions"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      cover_letter_versions: {
        Row: {
          content: Json
          created_at: string
          id: string
          letter_id: string
          note: string | null
          user_id: string
          version_no: number
        }
        Insert: {
          content: Json
          created_at?: string
          id?: string
          letter_id: string
          note?: string | null
          user_id?: string
          version_no: number
        }
        Update: {
          content?: Json
          created_at?: string
          id?: string
          letter_id?: string
          note?: string | null
          user_id?: string
          version_no?: number
        }
        Relationships: [
          {
            foreignKeyName: "cover_letter_versions_letter_id_user_id_fkey"
            columns: ["letter_id", "user_id"]
            isOneToOne: false
            referencedRelation: "cover_letters"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      cover_letters: {
        Row: {
          analysis_id: string | null
          created_at: string
          draft: Json
          id: string
          job_id: string | null
          title: string
          updated_at: string
          user_id: string
        }
        Insert: {
          analysis_id?: string | null
          created_at?: string
          draft?: Json
          id?: string
          job_id?: string | null
          title: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          analysis_id?: string | null
          created_at?: string
          draft?: Json
          id?: string
          job_id?: string | null
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "cover_letters_analysis_id_user_id_fkey"
            columns: ["analysis_id", "user_id"]
            isOneToOne: false
            referencedRelation: "ai_analyses"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "cover_letters_job_id_user_id_fkey"
            columns: ["job_id", "user_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      inbox_companies: {
        Row: {
          board: Database["public"]["Enums"]["inbox_board"]
          created_at: string
          id: string
          name: string
          slug: string
          user_id: string
        }
        Insert: {
          board: Database["public"]["Enums"]["inbox_board"]
          created_at?: string
          id?: string
          name: string
          slug: string
          user_id?: string
        }
        Update: {
          board?: Database["public"]["Enums"]["inbox_board"]
          created_at?: string
          id?: string
          name?: string
          slug?: string
          user_id?: string
        }
        Relationships: []
      }
      inbox_items: {
        Row: {
          company: string
          created_at: string
          dedupe_key: string
          description: string | null
          external_id: string
          fit: number | null
          id: string
          job_id: string | null
          level: Database["public"]["Enums"]["inbox_level"] | null
          location: string | null
          posted_at: string | null
          reason: string | null
          remote: boolean
          salary: string | null
          scored_at: string | null
          source: string
          status: Database["public"]["Enums"]["inbox_status"]
          title: string
          updated_at: string
          url: string
          user_id: string
          years: number | null
        }
        Insert: {
          company: string
          created_at?: string
          dedupe_key: string
          description?: string | null
          external_id: string
          fit?: number | null
          id?: string
          job_id?: string | null
          level?: Database["public"]["Enums"]["inbox_level"] | null
          location?: string | null
          posted_at?: string | null
          reason?: string | null
          remote?: boolean
          salary?: string | null
          scored_at?: string | null
          source: string
          status?: Database["public"]["Enums"]["inbox_status"]
          title: string
          updated_at?: string
          url: string
          user_id?: string
          years?: number | null
        }
        Update: {
          company?: string
          created_at?: string
          dedupe_key?: string
          description?: string | null
          external_id?: string
          fit?: number | null
          id?: string
          job_id?: string | null
          level?: Database["public"]["Enums"]["inbox_level"] | null
          location?: string | null
          posted_at?: string | null
          reason?: string | null
          remote?: boolean
          salary?: string | null
          scored_at?: string | null
          source?: string
          status?: Database["public"]["Enums"]["inbox_status"]
          title?: string
          updated_at?: string
          url?: string
          user_id?: string
          years?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "inbox_items_job_id_user_id_fkey"
            columns: ["job_id", "user_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      inbox_settings: {
        Row: {
          adzuna_country: string | null
          adzuna_where: string | null
          created_at: string
          enabled: boolean
          exclude_words: string[]
          last_errors: string[]
          levels: Database["public"]["Enums"]["inbox_level"][]
          locations: string[]
          max_age_days: number
          min_fit: number
          muted_companies: string[]
          refreshed_at: string | null
          remote_ok: boolean
          remotive_fetched_at: string | null
          title_keywords: string[]
          updated_at: string
          use_adzuna: boolean
          use_boards: boolean
          use_remotive: boolean
          user_id: string
        }
        Insert: {
          adzuna_country?: string | null
          adzuna_where?: string | null
          created_at?: string
          enabled?: boolean
          exclude_words?: string[]
          last_errors?: string[]
          levels?: Database["public"]["Enums"]["inbox_level"][]
          locations?: string[]
          max_age_days?: number
          min_fit?: number
          muted_companies?: string[]
          refreshed_at?: string | null
          remote_ok?: boolean
          remotive_fetched_at?: string | null
          title_keywords?: string[]
          updated_at?: string
          use_adzuna?: boolean
          use_boards?: boolean
          use_remotive?: boolean
          user_id?: string
        }
        Update: {
          adzuna_country?: string | null
          adzuna_where?: string | null
          created_at?: string
          enabled?: boolean
          exclude_words?: string[]
          last_errors?: string[]
          levels?: Database["public"]["Enums"]["inbox_level"][]
          locations?: string[]
          max_age_days?: number
          min_fit?: number
          muted_companies?: string[]
          refreshed_at?: string | null
          remote_ok?: boolean
          remotive_fetched_at?: string | null
          title_keywords?: string[]
          updated_at?: string
          use_adzuna?: boolean
          use_boards?: boolean
          use_remotive?: boolean
          user_id?: string
        }
        Relationships: []
      }
      job_contacts: {
        Row: {
          created_at: string
          email: string | null
          id: string
          job_id: string
          name: string
          phone: string | null
          role: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          email?: string | null
          id?: string
          job_id: string
          name: string
          phone?: string | null
          role?: string | null
          updated_at?: string
          user_id?: string
        }
        Update: {
          created_at?: string
          email?: string | null
          id?: string
          job_id?: string
          name?: string
          phone?: string | null
          role?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "job_contacts_job_id_user_id_fkey"
            columns: ["job_id", "user_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      job_events: {
        Row: {
          at: string
          from_status: Database["public"]["Enums"]["job_status"] | null
          id: string
          job_id: string
          to_status: Database["public"]["Enums"]["job_status"] | null
          type: Database["public"]["Enums"]["job_event_type"]
          user_id: string
        }
        Insert: {
          at?: string
          from_status?: Database["public"]["Enums"]["job_status"] | null
          id?: string
          job_id: string
          to_status?: Database["public"]["Enums"]["job_status"] | null
          type: Database["public"]["Enums"]["job_event_type"]
          user_id?: string
        }
        Update: {
          at?: string
          from_status?: Database["public"]["Enums"]["job_status"] | null
          id?: string
          job_id?: string
          to_status?: Database["public"]["Enums"]["job_status"] | null
          type?: Database["public"]["Enums"]["job_event_type"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "job_events_job_id_user_id_fkey"
            columns: ["job_id", "user_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      job_notes: {
        Row: {
          body: string
          created_at: string
          id: string
          job_id: string
          kind: Database["public"]["Enums"]["job_note_kind"]
          updated_at: string
          user_id: string
        }
        Insert: {
          body: string
          created_at?: string
          id?: string
          job_id: string
          kind?: Database["public"]["Enums"]["job_note_kind"]
          updated_at?: string
          user_id?: string
        }
        Update: {
          body?: string
          created_at?: string
          id?: string
          job_id?: string
          kind?: Database["public"]["Enums"]["job_note_kind"]
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "job_notes_job_id_user_id_fkey"
            columns: ["job_id", "user_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      jobs: {
        Row: {
          company: string
          created_at: string
          date_applied: string | null
          date_discovered: string | null
          date_posted: string | null
          deadline: string | null
          description: string | null
          employment_type: Database["public"]["Enums"]["employment_type"] | null
          id: string
          location: string | null
          position: number
          posting_url: string | null
          salary_range: string | null
          status: Database["public"]["Enums"]["job_status"]
          title: string
          updated_at: string
          user_id: string
        }
        Insert: {
          company: string
          created_at?: string
          date_applied?: string | null
          date_discovered?: string | null
          date_posted?: string | null
          deadline?: string | null
          description?: string | null
          employment_type?:
            | Database["public"]["Enums"]["employment_type"]
            | null
          id?: string
          location?: string | null
          position?: number
          posting_url?: string | null
          salary_range?: string | null
          status?: Database["public"]["Enums"]["job_status"]
          title: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          company?: string
          created_at?: string
          date_applied?: string | null
          date_discovered?: string | null
          date_posted?: string | null
          deadline?: string | null
          description?: string | null
          employment_type?:
            | Database["public"]["Enums"]["employment_type"]
            | null
          id?: string
          location?: string | null
          position?: number
          posting_url?: string | null
          salary_range?: string | null
          status?: Database["public"]["Enums"]["job_status"]
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      keyword_synonyms: {
        Row: {
          created_at: string
          id: string
          terms: string[]
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          terms: string[]
          updated_at?: string
          user_id?: string
        }
        Update: {
          created_at?: string
          id?: string
          terms?: string[]
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      library_entries: {
        Row: {
          category: Database["public"]["Enums"]["library_category"]
          created_at: string
          details: Json
          employment_type: Database["public"]["Enums"]["employment_type"] | null
          end_date: string | null
          id: string
          is_current: boolean
          location: string | null
          organization: string | null
          sort_order: number
          start_date: string | null
          title: string
          updated_at: string
          user_id: string
        }
        Insert: {
          category: Database["public"]["Enums"]["library_category"]
          created_at?: string
          details?: Json
          employment_type?:
            | Database["public"]["Enums"]["employment_type"]
            | null
          end_date?: string | null
          id?: string
          is_current?: boolean
          location?: string | null
          organization?: string | null
          sort_order?: number
          start_date?: string | null
          title: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          category?: Database["public"]["Enums"]["library_category"]
          created_at?: string
          details?: Json
          employment_type?:
            | Database["public"]["Enums"]["employment_type"]
            | null
          end_date?: string | null
          id?: string
          is_current?: boolean
          location?: string | null
          organization?: string | null
          sort_order?: number
          start_date?: string | null
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      library_items: {
        Row: {
          created_at: string
          entry_id: string
          id: string
          kind: Database["public"]["Enums"]["library_item_kind"]
          link: string | null
          link_label: string | null
          sort_order: number
          text: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          entry_id: string
          id?: string
          kind: Database["public"]["Enums"]["library_item_kind"]
          link?: string | null
          link_label?: string | null
          sort_order?: number
          text: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          created_at?: string
          entry_id?: string
          id?: string
          kind?: Database["public"]["Enums"]["library_item_kind"]
          link?: string | null
          link_label?: string | null
          sort_order?: number
          text?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "library_items_entry_id_user_id_fkey"
            columns: ["entry_id", "user_id"]
            isOneToOne: false
            referencedRelation: "library_entries"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          email: string | null
          full_name: string | null
          links: Json
          location: string | null
          phone: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          email?: string | null
          full_name?: string | null
          links?: Json
          location?: string | null
          phone?: string | null
          updated_at?: string
          user_id?: string
        }
        Update: {
          created_at?: string
          email?: string | null
          full_name?: string | null
          links?: Json
          location?: string | null
          phone?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      resume_versions: {
        Row: {
          content: Json
          created_at: string
          id: string
          note: string | null
          resume_id: string
          user_id: string
          version_no: number
        }
        Insert: {
          content: Json
          created_at?: string
          id?: string
          note?: string | null
          resume_id: string
          user_id?: string
          version_no: number
        }
        Update: {
          content?: Json
          created_at?: string
          id?: string
          note?: string | null
          resume_id?: string
          user_id?: string
          version_no?: number
        }
        Relationships: [
          {
            foreignKeyName: "resume_versions_resume_id_user_id_fkey"
            columns: ["resume_id", "user_id"]
            isOneToOne: false
            referencedRelation: "resumes"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      resumes: {
        Row: {
          analysis_id: string | null
          created_at: string
          draft: Json
          id: string
          job_id: string | null
          title: string
          updated_at: string
          user_id: string
        }
        Insert: {
          analysis_id?: string | null
          created_at?: string
          draft?: Json
          id?: string
          job_id?: string | null
          title: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          analysis_id?: string | null
          created_at?: string
          draft?: Json
          id?: string
          job_id?: string | null
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "resumes_analysis_id_user_id_fkey"
            columns: ["analysis_id", "user_id"]
            isOneToOne: false
            referencedRelation: "ai_analyses"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "resumes_job_id_user_id_fkey"
            columns: ["job_id", "user_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      settings: {
        Row: {
          created_at: string
          gemini_daily_limit: number
          primary_model: string | null
          synonyms_seeded: boolean
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          gemini_daily_limit?: number
          primary_model?: string | null
          synonyms_seeded?: boolean
          updated_at?: string
          user_id?: string
        }
        Update: {
          created_at?: string
          gemini_daily_limit?: number
          primary_model?: string | null
          synonyms_seeded?: boolean
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      skill_links: {
        Row: {
          created_at: string
          entry_id: string | null
          id: string
          item_id: string | null
          skill_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          entry_id?: string | null
          id?: string
          item_id?: string | null
          skill_id: string
          user_id?: string
        }
        Update: {
          created_at?: string
          entry_id?: string | null
          id?: string
          item_id?: string | null
          skill_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "skill_links_entry_id_user_id_fkey"
            columns: ["entry_id", "user_id"]
            isOneToOne: false
            referencedRelation: "library_entries"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "skill_links_item_id_user_id_fkey"
            columns: ["item_id", "user_id"]
            isOneToOne: false
            referencedRelation: "library_items"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "skill_links_skill_id_user_id_fkey"
            columns: ["skill_id", "user_id"]
            isOneToOne: false
            referencedRelation: "skills"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      skills: {
        Row: {
          created_at: string
          description: string | null
          id: string
          name: string
          proficiency: number | null
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          name: string
          proficiency?: number | null
          updated_at?: string
          user_id?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          name?: string
          proficiency?: number | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      claim_ai_request: { Args: { max_per_hour: number }; Returns: boolean }
      record_ai_usage: {
        Args: {
          p_calls: number
          p_day: string
          p_exhausted: boolean
          p_provider: Database["public"]["Enums"]["ai_provider"]
          p_tokens: number
        }
        Returns: undefined
      }
    }
    Enums: {
      ai_provider: "gemini" | "groq"
      employment_type:
        | "full_time"
        | "part_time"
        | "contract"
        | "temporary"
        | "internship"
        | "freelance"
        | "other"
      inbox_board: "greenhouse" | "lever" | "ashby"
      inbox_level: "intern" | "associate" | "mid" | "senior" | "unknown"
      inbox_status: "new" | "dismissed" | "added"
      job_event_type: "created" | "status_changed"
      job_note_kind: "note" | "interview"
      job_status:
        | "interested"
        | "applied"
        | "interview"
        | "rejected"
        | "offered"
      library_category:
        | "experience"
        | "education"
        | "certification"
        | "project"
        | "volunteer"
        | "publication"
        | "award"
        | "language"
        | "summary"
        | "other"
      library_item_kind:
        | "responsibility"
        | "achievement"
        | "coursework"
        | "bullet"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      ai_provider: ["gemini", "groq"],
      employment_type: [
        "full_time",
        "part_time",
        "contract",
        "temporary",
        "internship",
        "freelance",
        "other",
      ],
      inbox_board: ["greenhouse", "lever", "ashby"],
      inbox_level: ["intern", "associate", "mid", "senior", "unknown"],
      inbox_status: ["new", "dismissed", "added"],
      job_event_type: ["created", "status_changed"],
      job_note_kind: ["note", "interview"],
      job_status: ["interested", "applied", "interview", "rejected", "offered"],
      library_category: [
        "experience",
        "education",
        "certification",
        "project",
        "volunteer",
        "publication",
        "award",
        "language",
        "summary",
        "other",
      ],
      library_item_kind: [
        "responsibility",
        "achievement",
        "coursework",
        "bullet",
      ],
    },
  },
} as const
