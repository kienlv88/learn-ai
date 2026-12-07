export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type UserRole = "admin" | "teacher" | "student";
export type ClassMemberStatus = "pending" | "approved";
export type ClassMaterialType = "document" | "video" | "recording" | "link";

export type Database = {
  __InternalSupabase: {
    PostgrestVersion: "14.5";
  };
  public: {
    Tables: {
      users: {
        Row: {
          id: string;
          email: string;
          full_name: string;
          role: UserRole;
          created_at: string;
        };
        ComputedFields: never;
        Insert: {
          id: string;
          email: string;
          full_name?: string;
          role: UserRole;
          created_at?: string;
        };
        Update: {
          id?: string;
          email?: string;
          full_name?: string;
          role?: UserRole;
          created_at?: string;
        };
        Relationships: [];
      };
      classes: {
        Row: {
          id: string;
          name: string;
          subject: string;
          grade_level: string;
          class_code: string;
          teacher_id: string;
          description: string;
          room_key: string;
          is_live: boolean;
          created_at: string;
        };
        ComputedFields: never;
        Insert: {
          id?: string;
          name: string;
          subject: string;
          grade_level: string;
          class_code: string;
          teacher_id: string;
          description?: string;
          room_key?: string;
          is_live?: boolean;
          created_at?: string;
        };
        Update: {
          id?: string;
          name?: string;
          subject?: string;
          grade_level?: string;
          class_code?: string;
          teacher_id?: string;
          description?: string;
          room_key?: string;
          is_live?: boolean;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "classes_teacher_id_fkey";
            columns: ["teacher_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      class_members: {
        Row: {
          id: string;
          class_id: string;
          student_id: string;
          status: ClassMemberStatus;
          joined_at: string;
        };
        ComputedFields: never;
        Insert: {
          id?: string;
          class_id: string;
          student_id: string;
          status?: ClassMemberStatus;
          joined_at?: string;
        };
        Update: {
          id?: string;
          class_id?: string;
          student_id?: string;
          status?: ClassMemberStatus;
          joined_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "class_members_class_id_fkey";
            columns: ["class_id"];
            isOneToOne: false;
            referencedRelation: "classes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "class_members_student_id_fkey";
            columns: ["student_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      class_materials: {
        Row: {
          id: string;
          class_id: string;
          uploaded_by: string;
          title: string;
          description: string;
          material_type: ClassMaterialType;
          file_url: string;
          storage_path: string | null;
          file_name: string | null;
          file_size: number | null;
          created_at: string;
        };
        ComputedFields: never;
        Insert: {
          id?: string;
          class_id: string;
          uploaded_by: string;
          title: string;
          description?: string;
          material_type: ClassMaterialType;
          file_url?: string;
          storage_path?: string | null;
          file_name?: string | null;
          file_size?: number | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          class_id?: string;
          uploaded_by?: string;
          title?: string;
          description?: string;
          material_type?: ClassMaterialType;
          file_url?: string;
          storage_path?: string | null;
          file_name?: string | null;
          file_size?: number | null;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "class_materials_class_id_fkey";
            columns: ["class_id"];
            isOneToOne: false;
            referencedRelation: "classes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "class_materials_uploaded_by_fkey";
            columns: ["uploaded_by"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      class_messages: {
        Row: {
          id: string;
          class_id: string;
          sender_id: string;
          sender_name: string;
          sender_role: UserRole;
          content: string;
          created_at: string;
        };
        ComputedFields: never;
        Insert: {
          id?: string;
          class_id: string;
          sender_id: string;
          sender_name: string;
          sender_role: UserRole;
          content: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          class_id?: string;
          sender_id?: string;
          sender_name?: string;
          sender_role?: UserRole;
          content?: string;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "class_messages_class_id_fkey";
            columns: ["class_id"];
            isOneToOne: false;
            referencedRelation: "classes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "class_messages_sender_id_fkey";
            columns: ["sender_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      class_attendance: {
        Row: {
          id: string;
          class_id: string;
          student_id: string;
          session_date: string;
          status: "present" | "late" | "absent";
          checked_in_at: string;
          stars: number;
        };
        ComputedFields: never;
        Insert: {
          id?: string;
          class_id: string;
          student_id: string;
          session_date?: string;
          status?: "present" | "late" | "absent";
          checked_in_at?: string;
          stars?: number;
        };
        Update: {
          id?: string;
          class_id?: string;
          student_id?: string;
          session_date?: string;
          status?: "present" | "late" | "absent";
          checked_in_at?: string;
          stars?: number;
        };
        Relationships: [];
      };
      classroom_shared_works: {
        Row: {
          id: string;
          class_id: string;
          author_id: string;
          author_name: string;
          author_role: UserRole;
          caption: string;
          storage_path: string;
          is_pinned_on_board: boolean;
          teacher_comment: string;
          approval_status: "pending" | "approved" | "rejected";
          annotations: Record<string, unknown>[];
          created_at: string;
        };
        ComputedFields: never;
        Insert: {
          id?: string;
          class_id: string;
          author_id: string;
          author_name: string;
          author_role: UserRole;
          caption?: string;
          storage_path: string;
          is_pinned_on_board?: boolean;
          teacher_comment?: string;
          approval_status?: "pending" | "approved" | "rejected";
          annotations?: Record<string, unknown>[];
          created_at?: string;
        };
        Update: {
          id?: string;
          class_id?: string;
          author_id?: string;
          author_name?: string;
          author_role?: UserRole;
          caption?: string;
          storage_path?: string;
          is_pinned_on_board?: boolean;
          teacher_comment?: string;
          approval_status?: "pending" | "approved" | "rejected";
          annotations?: Record<string, unknown>[];
          created_at?: string;
        };
        Relationships: [];
      };
      question_bank: {
        Row: {
          id: string;
          teacher_id: string;
          subject: string;
          grade_level: string;
          topic: string;
          difficulty: string;
          question_type: string;
          content_json: NonNullable<Json>;
          answer_key_json: NonNullable<Json>;
          created_at: string;
        };
        ComputedFields: never;
        Insert: {
          id?: string;
          teacher_id: string;
          subject: string;
          grade_level: string;
          topic: string;
          difficulty?: string;
          question_type: string;
          content_json?: NonNullable<Json>;
          answer_key_json?: NonNullable<Json>;
          created_at?: string;
        };
        Update: {
          id?: string;
          teacher_id?: string;
          subject?: string;
          grade_level?: string;
          topic?: string;
          difficulty?: string;
          question_type?: string;
          content_json?: NonNullable<Json>;
          answer_key_json?: NonNullable<Json>;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "question_bank_teacher_id_fkey";
            columns: ["teacher_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      assignments: {
        Row: {
          id: string;
          class_id: string;
          title: string;
          description: string;
          due_date: string | null;
          time_limit_minutes: number | null;
          questions_json: NonNullable<Json>;
          status: "draft" | "published";
          total_points: number;
          created_at: string;
        };
        ComputedFields: never;
        Insert: {
          id?: string;
          class_id: string;
          title: string;
          description?: string;
          due_date?: string | null;
          time_limit_minutes?: number | null;
          questions_json?: NonNullable<Json>;
          status?: "draft" | "published";
          total_points?: number;
          created_at?: string;
        };
        Update: {
          id?: string;
          class_id?: string;
          title?: string;
          description?: string;
          due_date?: string | null;
          time_limit_minutes?: number | null;
          questions_json?: NonNullable<Json>;
          status?: "draft" | "published";
          total_points?: number;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "assignments_class_id_fkey";
            columns: ["class_id"];
            isOneToOne: false;
            referencedRelation: "classes";
            referencedColumns: ["id"];
          },
        ];
      };
      assignment_attempts: {
        Row: {
          id: string;
          assignment_id: string;
          student_id: string;
          started_at: string;
          draft_answers_json: NonNullable<Json>;
          submitted_at: string | null;
        };
        ComputedFields: never;
        Insert: {
          id?: string;
          assignment_id: string;
          student_id: string;
          started_at?: string;
          draft_answers_json?: NonNullable<Json>;
          submitted_at?: string | null;
        };
        Update: {
          id?: string;
          assignment_id?: string;
          student_id?: string;
          started_at?: string;
          draft_answers_json?: NonNullable<Json>;
          submitted_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "assignment_attempts_assignment_id_fkey";
            columns: ["assignment_id"];
            isOneToOne: false;
            referencedRelation: "assignments";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "assignment_attempts_student_id_fkey";
            columns: ["student_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      submissions: {
        Row: {
          id: string;
          assignment_id: string;
          student_id: string;
          answers_json: NonNullable<Json>;
          image_urls: string[];
          score: number | null;
          ai_feedback_json: Json | null;
          duration_seconds: number | null;
          submitted_at: string;
          graded_at: string | null;
        };
        ComputedFields: never;
        Insert: {
          id?: string;
          assignment_id: string;
          student_id: string;
          answers_json?: NonNullable<Json>;
          image_urls?: string[];
          score?: number | null;
          ai_feedback_json?: Json | null;
          duration_seconds?: number | null;
          submitted_at?: string;
          graded_at?: string | null;
        };
        Update: {
          id?: string;
          assignment_id?: string;
          student_id?: string;
          answers_json?: NonNullable<Json>;
          image_urls?: string[];
          score?: number | null;
          ai_feedback_json?: Json | null;
          duration_seconds?: number | null;
          submitted_at?: string;
          graded_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "submissions_assignment_id_fkey";
            columns: ["assignment_id"];
            isOneToOne: false;
            referencedRelation: "assignments";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "submissions_student_id_fkey";
            columns: ["student_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      student_analytics: {
        Row: {
          id: string;
          student_id: string;
          class_id: string;
          weak_topics_json: NonNullable<Json>;
          strengths_json: NonNullable<Json>;
          trend_summary: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          id?: string;
          student_id: string;
          class_id: string;
          weak_topics_json?: NonNullable<Json>;
          strengths_json?: NonNullable<Json>;
          trend_summary?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          student_id?: string;
          class_id?: string;
          weak_topics_json?: NonNullable<Json>;
          strengths_json?: NonNullable<Json>;
          trend_summary?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "student_analytics_student_id_fkey";
            columns: ["student_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "student_analytics_class_id_fkey";
            columns: ["class_id"];
            isOneToOne: false;
            referencedRelation: "classes";
            referencedColumns: ["id"];
          },
        ];
      };
      teacher_managed_students: {
        Row: {
          id: string;
          teacher_id: string;
          student_id: string;
          parent_phone: string;
          note: string;
          created_at: string;
        };
        ComputedFields: never;
        Insert: {
          id?: string;
          teacher_id: string;
          student_id: string;
          parent_phone?: string;
          note?: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          teacher_id?: string;
          student_id?: string;
          parent_phone?: string;
          note?: string;
          created_at?: string;
        };
        Relationships: [];
      };
      student_tuition_records: {
        Row: {
          id: string;
          teacher_id: string;
          student_id: string;
          class_id: string | null;
          billing_period: string;
          amount_due: number;
          amount_paid: number;
          status: "unpaid" | "partial" | "paid";
          due_date: string | null;
          paid_at: string | null;
          note: string;
          created_at: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          id?: string;
          teacher_id: string;
          student_id: string;
          class_id?: string | null;
          billing_period: string;
          amount_due?: number;
          amount_paid?: number;
          status?: "unpaid" | "partial" | "paid";
          due_date?: string | null;
          paid_at?: string | null;
          note?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          teacher_id?: string;
          student_id?: string;
          class_id?: string | null;
          billing_period?: string;
          amount_due?: number;
          amount_paid?: number;
          status?: "unpaid" | "partial" | "paid";
          due_date?: string | null;
          paid_at?: string | null;
          note?: string;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      join_class_by_code: {
        Args: {
          p_class_code: string;
        };
        Returns: Json;
      };
      record_graded_submission: {
        Args: {
          p_engine_secret: string;
          p_assignment_id: string;
          p_student_id: string;
          p_answers_json: Json;
          p_image_urls: string[];
          p_score: number;
          p_ai_feedback_json: Json;
          p_duration_seconds?: number | null;
        };
        Returns: string;
      };
      record_student_analytics: {
        Args: {
          p_engine_secret: string;
          p_student_id: string;
          p_class_id: string;
          p_weak_topics_json: Json;
          p_strengths_json: Json;
          p_trend_summary: string;
        };
        Returns: string;
      };
      save_teacher_gemini_key: {
        Args: {
          p_api_key: string;
        };
        Returns: Json;
      };
      get_teacher_gemini_key_status: {
        Args: Record<PropertyKey, never>;
        Returns: Json;
      };
      get_teacher_gemini_key_for_engine: {
        Args: {
          p_engine_secret: string;
          p_teacher_id: string;
        };
        Returns: string;
      };
      teacher_provision_student: {
        Args: {
          p_engine_secret: string;
          p_class_id: string | null;
          p_full_name: string;
          p_email: string;
          p_password: string;
          p_auto_enroll?: boolean;
        };
        Returns: Json;
      };
      teacher_reset_student_password: {
        Args: {
          p_engine_secret: string;
          p_student_id: string;
          p_new_password: string;
        };
        Returns: boolean;
      };
      teacher_disable_student_account: {
        Args: {
          p_engine_secret: string;
          p_student_id: string;
        };
        Returns: boolean;
      };
      admin_get_center_overview: {
        Args: {
          p_engine_secret: string;
        };
        Returns: Json;
      };
      admin_provision_teacher: {
        Args: {
          p_engine_secret: string;
          p_full_name: string;
          p_email: string;
          p_password: string;
        };
        Returns: Json;
      };
      admin_reset_teacher_password: {
        Args: {
          p_engine_secret: string;
          p_teacher_id: string;
          p_new_password: string;
        };
        Returns: boolean;
      };
      admin_disable_teacher_account: {
        Args: {
          p_engine_secret: string;
          p_teacher_id: string;
        };
        Returns: boolean;
      };
      admin_save_center_gemini_key: {
        Args: {
          p_engine_secret: string;
          p_api_key: string;
        };
        Returns: Json;
      };
      admin_get_center_gemini_key_status: {
        Args: {
          p_engine_secret: string;
        };
        Returns: Json;
      };
      self_register_account: {
        Args: {
          p_engine_secret: string;
          p_full_name: string;
          p_email: string;
          p_password: string;
          p_role: string;
        };
        Returns: string;
      };
      admin_provision_student: {
        Args: {
          p_engine_secret: string;
          p_full_name: string;
          p_email: string;
          p_password: string;
          p_class_id?: string | null;
        };
        Returns: string;
      };
      admin_reset_student_password: {
        Args: {
          p_engine_secret: string;
          p_student_id: string;
          p_new_password: string;
        };
        Returns: boolean;
      };
      admin_disable_student_account: {
        Args: {
          p_engine_secret: string;
          p_student_id: string;
        };
        Returns: boolean;
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

export type UserProfile = Database["public"]["Tables"]["users"]["Row"];
export type ClassRow = Database["public"]["Tables"]["classes"]["Row"];
export type ClassMemberRow = Database["public"]["Tables"]["class_members"]["Row"];
export type ClassMaterialRow = Database["public"]["Tables"]["class_materials"]["Row"];
export type ClassMessageRow = Database["public"]["Tables"]["class_messages"]["Row"];
export type QuestionBankRow = Database["public"]["Tables"]["question_bank"]["Row"];
export type AssignmentRow = Database["public"]["Tables"]["assignments"]["Row"];
export type SubmissionRow = Database["public"]["Tables"]["submissions"]["Row"];
export type StudentAnalyticsRow = Database["public"]["Tables"]["student_analytics"]["Row"];
