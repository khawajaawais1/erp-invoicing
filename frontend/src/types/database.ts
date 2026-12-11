export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  public: {
    Tables: {
      accounting_periods: {
        Row: {
          closed_at: string | null;
          closed_by: string | null;
          created_at: string;
          created_by: string | null;
          id: string;
          notes: string | null;
          organization_id: string;
          period_month: string;
          reopen_reason: string | null;
          reopened_at: string | null;
          reopened_by: string | null;
          snapshot: Json | null;
          status: Database['public']['Enums']['period_status'];
          updated_at: string;
          updated_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          closed_at?: string | null;
          closed_by?: string | null;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          notes?: string | null;
          organization_id: string;
          period_month: string;
          reopen_reason?: string | null;
          reopened_at?: string | null;
          reopened_by?: string | null;
          snapshot?: Json | null;
          status?: Database['public']['Enums']['period_status'];
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          closed_at?: string | null;
          closed_by?: string | null;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          notes?: string | null;
          organization_id?: string;
          period_month?: string;
          reopen_reason?: string | null;
          reopened_at?: string | null;
          reopened_by?: string | null;
          snapshot?: Json | null;
          status?: Database['public']['Enums']['period_status'];
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'accounting_periods_organization_id_fkey';
            columns: ['organization_id'];
            isOneToOne: false;
            referencedRelation: 'organizations';
            referencedColumns: ['id'];
          },
        ];
      };
      audit_logs: {
        Row: {
          action: Database['public']['Enums']['audit_action'];
          actor_id: string | null;
          after: Json | null;
          at: string;
          before: Json | null;
          changed_columns: string[] | null;
          id: number;
          organization_id: string | null;
          row_id: string | null;
          table_name: string;
        };
        ComputedFields: never;
        Insert: {
          action: Database['public']['Enums']['audit_action'];
          actor_id?: string | null;
          after?: Json | null;
          at?: string;
          before?: Json | null;
          changed_columns?: string[] | null;
          id?: never;
          organization_id?: string | null;
          row_id?: string | null;
          table_name: string;
        };
        Update: {
          action?: Database['public']['Enums']['audit_action'];
          actor_id?: string | null;
          after?: Json | null;
          at?: string;
          before?: Json | null;
          changed_columns?: string[] | null;
          id?: never;
          organization_id?: string | null;
          row_id?: string | null;
          table_name?: string;
        };
        Relationships: [];
      };
      brands: {
        Row: {
          archived_at: string | null;
          created_at: string;
          created_by: string | null;
          id: string;
          name: string;
          organization_id: string;
          updated_at: string;
          updated_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          archived_at?: string | null;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          name: string;
          organization_id: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          archived_at?: string | null;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          name?: string;
          organization_id?: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'brands_organization_id_fkey';
            columns: ['organization_id'];
            isOneToOne: false;
            referencedRelation: 'organizations';
            referencedColumns: ['id'];
          },
        ];
      };
      categories: {
        Row: {
          archived_at: string | null;
          code: string | null;
          created_at: string;
          created_by: string | null;
          id: string;
          name: string;
          organization_id: string;
          parent_id: string | null;
          updated_at: string;
          updated_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          archived_at?: string | null;
          code?: string | null;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          name: string;
          organization_id: string;
          parent_id?: string | null;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          archived_at?: string | null;
          code?: string | null;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          name?: string;
          organization_id?: string;
          parent_id?: string | null;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'categories_organization_id_fkey';
            columns: ['organization_id'];
            isOneToOne: false;
            referencedRelation: 'organizations';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'categories_organization_id_parent_id_fkey';
            columns: ['organization_id', 'parent_id'];
            isOneToOne: false;
            referencedRelation: 'categories';
            referencedColumns: ['organization_id', 'id'];
          },
        ];
      };
      document_sequences: {
        Row: {
          doc_type: string;
          fiscal_year: number;
          last_value: number;
          organization_id: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          doc_type: string;
          fiscal_year: number;
          last_value?: number;
          organization_id: string;
          updated_at?: string;
        };
        Update: {
          doc_type?: string;
          fiscal_year?: number;
          last_value?: number;
          organization_id?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'document_sequences_organization_id_fkey';
            columns: ['organization_id'];
            isOneToOne: false;
            referencedRelation: 'organizations';
            referencedColumns: ['id'];
          },
        ];
      };
      einvoice_credentials: {
        Row: {
          environment: string;
          organization_id: string;
          token: string;
          token_hint: string;
          updated_at: string;
          updated_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          environment: string;
          organization_id: string;
          token: string;
          token_hint: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          environment?: string;
          organization_id?: string;
          token?: string;
          token_hint?: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'einvoice_credentials_organization_id_fkey';
            columns: ['organization_id'];
            isOneToOne: false;
            referencedRelation: 'organizations';
            referencedColumns: ['id'];
          },
        ];
      };
      einvoice_settings: {
        Row: {
          auto_submit: boolean;
          created_at: string;
          default_scenario: string | null;
          enabled: boolean;
          environment: string;
          organization_id: string;
          updated_at: string;
          updated_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          auto_submit?: boolean;
          created_at?: string;
          default_scenario?: string | null;
          enabled?: boolean;
          environment?: string;
          organization_id: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          auto_submit?: boolean;
          created_at?: string;
          default_scenario?: string | null;
          enabled?: boolean;
          environment?: string;
          organization_id?: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'einvoice_settings_organization_id_fkey';
            columns: ['organization_id'];
            isOneToOne: true;
            referencedRelation: 'organizations';
            referencedColumns: ['id'];
          },
        ];
      };
      einvoice_submissions: {
        Row: {
          action: string;
          created_at: string;
          created_by: string | null;
          duration_ms: number | null;
          environment: string;
          errors: string[];
          fbr_invoice_number: string | null;
          http_status: number | null;
          id: string;
          invoice_id: string;
          organization_id: string;
          request: NonNullable<Json>;
          response: Json | null;
          scenario_id: string | null;
          status: string;
        };
        ComputedFields: never;
        Insert: {
          action?: string;
          created_at?: string;
          created_by?: string | null;
          duration_ms?: number | null;
          environment: string;
          errors?: string[];
          fbr_invoice_number?: string | null;
          http_status?: number | null;
          id?: string;
          invoice_id: string;
          organization_id: string;
          request: NonNullable<Json>;
          response?: Json | null;
          scenario_id?: string | null;
          status: string;
        };
        Update: {
          action?: string;
          created_at?: string;
          created_by?: string | null;
          duration_ms?: number | null;
          environment?: string;
          errors?: string[];
          fbr_invoice_number?: string | null;
          http_status?: number | null;
          id?: string;
          invoice_id?: string;
          organization_id?: string;
          request?: NonNullable<Json>;
          response?: Json | null;
          scenario_id?: string | null;
          status?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'einvoice_submissions_organization_id_fkey';
            columns: ['organization_id'];
            isOneToOne: false;
            referencedRelation: 'organizations';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'einvoice_submissions_organization_id_invoice_id_fkey';
            columns: ['organization_id', 'invoice_id'];
            isOneToOne: false;
            referencedRelation: 'deliverable_invoice_list';
            referencedColumns: ['organization_id', 'id'];
          },
          {
            foreignKeyName: 'einvoice_submissions_organization_id_invoice_id_fkey';
            columns: ['organization_id', 'invoice_id'];
            isOneToOne: false;
            referencedRelation: 'invoice_list';
            referencedColumns: ['organization_id', 'id'];
          },
          {
            foreignKeyName: 'einvoice_submissions_organization_id_invoice_id_fkey';
            columns: ['organization_id', 'invoice_id'];
            isOneToOne: false;
            referencedRelation: 'invoices';
            referencedColumns: ['organization_id', 'id'];
          },
        ];
      };
      hs_codes: {
        Row: {
          archived_at: string | null;
          code: string;
          created_at: string;
          created_by: string | null;
          default_tax_category: Database['public']['Enums']['tax_category'];
          default_tax_rate: number | null;
          description: string;
          id: string;
          organization_id: string;
          uom_code: string | null;
          updated_at: string;
          updated_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          archived_at?: string | null;
          code: string;
          created_at?: string;
          created_by?: string | null;
          default_tax_category?: Database['public']['Enums']['tax_category'];
          default_tax_rate?: number | null;
          description: string;
          id?: string;
          organization_id: string;
          uom_code?: string | null;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          archived_at?: string | null;
          code?: string;
          created_at?: string;
          created_by?: string | null;
          default_tax_category?: Database['public']['Enums']['tax_category'];
          default_tax_rate?: number | null;
          description?: string;
          id?: string;
          organization_id?: string;
          uom_code?: string | null;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'hs_codes_organization_id_fkey';
            columns: ['organization_id'];
            isOneToOne: false;
            referencedRelation: 'organizations';
            referencedColumns: ['id'];
          },
        ];
      };
      invitations: {
        Row: {
          accepted_at: string | null;
          accepted_by: string | null;
          created_at: string;
          created_by: string | null;
          email: string;
          expires_at: string;
          id: string;
          invited_by: string | null;
          organization_id: string;
          revoked_at: string | null;
          role: Database['public']['Enums']['org_role'];
          token_hash: string;
          updated_at: string;
          updated_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          accepted_at?: string | null;
          accepted_by?: string | null;
          created_at?: string;
          created_by?: string | null;
          email: string;
          expires_at?: string;
          id?: string;
          invited_by?: string | null;
          organization_id: string;
          revoked_at?: string | null;
          role: Database['public']['Enums']['org_role'];
          token_hash: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          accepted_at?: string | null;
          accepted_by?: string | null;
          created_at?: string;
          created_by?: string | null;
          email?: string;
          expires_at?: string;
          id?: string;
          invited_by?: string | null;
          organization_id?: string;
          revoked_at?: string | null;
          role?: Database['public']['Enums']['org_role'];
          token_hash?: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'invitations_organization_id_fkey';
            columns: ['organization_id'];
            isOneToOne: false;
            referencedRelation: 'organizations';
            referencedColumns: ['id'];
          },
        ];
      };
      invoice_emails: {
        Row: {
          cc_addresses: string[];
          created_at: string;
          created_by: string | null;
          error: string | null;
          id: string;
          invoice_id: string;
          organization_id: string;
          provider_id: string | null;
          status: string;
          subject: string;
          to_addresses: string[];
        };
        ComputedFields: never;
        Insert: {
          cc_addresses?: string[];
          created_at?: string;
          created_by?: string | null;
          error?: string | null;
          id?: string;
          invoice_id: string;
          organization_id: string;
          provider_id?: string | null;
          status: string;
          subject: string;
          to_addresses: string[];
        };
        Update: {
          cc_addresses?: string[];
          created_at?: string;
          created_by?: string | null;
          error?: string | null;
          id?: string;
          invoice_id?: string;
          organization_id?: string;
          provider_id?: string | null;
          status?: string;
          subject?: string;
          to_addresses?: string[];
        };
        Relationships: [
          {
            foreignKeyName: 'invoice_emails_organization_id_fkey';
            columns: ['organization_id'];
            isOneToOne: false;
            referencedRelation: 'organizations';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'invoice_emails_organization_id_invoice_id_fkey';
            columns: ['organization_id', 'invoice_id'];
            isOneToOne: false;
            referencedRelation: 'deliverable_invoice_list';
            referencedColumns: ['organization_id', 'id'];
          },
          {
            foreignKeyName: 'invoice_emails_organization_id_invoice_id_fkey';
            columns: ['organization_id', 'invoice_id'];
            isOneToOne: false;
            referencedRelation: 'invoice_list';
            referencedColumns: ['organization_id', 'id'];
          },
          {
            foreignKeyName: 'invoice_emails_organization_id_invoice_id_fkey';
            columns: ['organization_id', 'invoice_id'];
            isOneToOne: false;
            referencedRelation: 'invoices';
            referencedColumns: ['organization_id', 'id'];
          },
        ];
      };
      invoice_line_taxes: {
        Row: {
          amount: number;
          amount_per_unit: number | null;
          base: number;
          code: string;
          id: string;
          invoice_id: string;
          is_exempt: boolean;
          kind: Database['public']['Enums']['tax_kind'];
          line_id: string;
          name: string;
          organization_id: string;
          rate: number | null;
          rule_id: string | null;
          sort_order: number;
          tax_type_id: string | null;
          treatment: Database['public']['Enums']['tax_treatment'];
        };
        ComputedFields: never;
        Insert: {
          amount: number;
          amount_per_unit?: number | null;
          base: number;
          code: string;
          id?: string;
          invoice_id: string;
          is_exempt?: boolean;
          kind: Database['public']['Enums']['tax_kind'];
          line_id: string;
          name: string;
          organization_id: string;
          rate?: number | null;
          rule_id?: string | null;
          sort_order?: number;
          tax_type_id?: string | null;
          treatment: Database['public']['Enums']['tax_treatment'];
        };
        Update: {
          amount?: number;
          amount_per_unit?: number | null;
          base?: number;
          code?: string;
          id?: string;
          invoice_id?: string;
          is_exempt?: boolean;
          kind?: Database['public']['Enums']['tax_kind'];
          line_id?: string;
          name?: string;
          organization_id?: string;
          rate?: number | null;
          rule_id?: string | null;
          sort_order?: number;
          tax_type_id?: string | null;
          treatment?: Database['public']['Enums']['tax_treatment'];
        };
        Relationships: [
          {
            foreignKeyName: 'invoice_line_taxes_organization_id_invoice_id_fkey';
            columns: ['organization_id', 'invoice_id'];
            isOneToOne: false;
            referencedRelation: 'deliverable_invoice_list';
            referencedColumns: ['organization_id', 'id'];
          },
          {
            foreignKeyName: 'invoice_line_taxes_organization_id_invoice_id_fkey';
            columns: ['organization_id', 'invoice_id'];
            isOneToOne: false;
            referencedRelation: 'invoice_list';
            referencedColumns: ['organization_id', 'id'];
          },
          {
            foreignKeyName: 'invoice_line_taxes_organization_id_invoice_id_fkey';
            columns: ['organization_id', 'invoice_id'];
            isOneToOne: false;
            referencedRelation: 'invoices';
            referencedColumns: ['organization_id', 'id'];
          },
          {
            foreignKeyName: 'invoice_line_taxes_organization_id_line_id_fkey';
            columns: ['organization_id', 'line_id'];
            isOneToOne: false;
            referencedRelation: 'invoice_lines';
            referencedColumns: ['organization_id', 'id'];
          },
        ];
      };
      invoice_lines: {
        Row: {
          created_at: string;
          created_by: string | null;
          description: string | null;
          discount: number;
          hs_code: string | null;
          id: string;
          invoice_id: string;
          line_no: number;
          line_total: number;
          organization_id: string;
          original_line_id: string | null;
          product_id: string;
          product_name: string | null;
          product_sku: string | null;
          qty: number;
          qty_base: number;
          rate: number;
          tax_total: number;
          unit_code: string | null;
          unit_cost: number | null;
          unit_factor: number;
          unit_id: string;
          uom_code: string | null;
          updated_at: string;
          updated_by: string | null;
          value: number;
          withheld_total: number;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by?: string | null;
          description?: string | null;
          discount?: number;
          hs_code?: string | null;
          id?: string;
          invoice_id: string;
          line_no: number;
          line_total?: number;
          organization_id: string;
          original_line_id?: string | null;
          product_id: string;
          product_name?: string | null;
          product_sku?: string | null;
          qty: number;
          qty_base: number;
          rate: number;
          tax_total?: number;
          unit_code?: string | null;
          unit_cost?: number | null;
          unit_factor: number;
          unit_id: string;
          uom_code?: string | null;
          updated_at?: string;
          updated_by?: string | null;
          value?: number;
          withheld_total?: number;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          description?: string | null;
          discount?: number;
          hs_code?: string | null;
          id?: string;
          invoice_id?: string;
          line_no?: number;
          line_total?: number;
          organization_id?: string;
          original_line_id?: string | null;
          product_id?: string;
          product_name?: string | null;
          product_sku?: string | null;
          qty?: number;
          qty_base?: number;
          rate?: number;
          tax_total?: number;
          unit_code?: string | null;
          unit_cost?: number | null;
          unit_factor?: number;
          unit_id?: string;
          uom_code?: string | null;
          updated_at?: string;
          updated_by?: string | null;
          value?: number;
          withheld_total?: number;
        };
        Relationships: [
          {
            foreignKeyName: 'invoice_lines_organization_id_invoice_id_fkey';
            columns: ['organization_id', 'invoice_id'];
            isOneToOne: false;
            referencedRelation: 'deliverable_invoice_list';
            referencedColumns: ['organization_id', 'id'];
          },
          {
            foreignKeyName: 'invoice_lines_organization_id_invoice_id_fkey';
            columns: ['organization_id', 'invoice_id'];
            isOneToOne: false;
            referencedRelation: 'invoice_list';
            referencedColumns: ['organization_id', 'id'];
          },
          {
            foreignKeyName: 'invoice_lines_organization_id_invoice_id_fkey';
            columns: ['organization_id', 'invoice_id'];
            isOneToOne: false;
            referencedRelation: 'invoices';
            referencedColumns: ['organization_id', 'id'];
          },
          {
            foreignKeyName: 'invoice_lines_organization_id_original_line_id_fkey';
            columns: ['organization_id', 'original_line_id'];
            isOneToOne: false;
            referencedRelation: 'invoice_lines';
            referencedColumns: ['organization_id', 'id'];
          },
          {
            foreignKeyName: 'invoice_lines_organization_id_product_id_fkey';
            columns: ['organization_id', 'product_id'];
            isOneToOne: false;
            referencedRelation: 'product_list';
            referencedColumns: ['organization_id', 'id'];
          },
          {
            foreignKeyName: 'invoice_lines_organization_id_product_id_fkey';
            columns: ['organization_id', 'product_id'];
            isOneToOne: false;
            referencedRelation: 'products';
            referencedColumns: ['organization_id', 'id'];
          },
          {
            foreignKeyName: 'invoice_lines_organization_id_unit_id_fkey';
            columns: ['organization_id', 'unit_id'];
            isOneToOne: false;
            referencedRelation: 'units';
            referencedColumns: ['organization_id', 'id'];
          },
        ];
      };
      invoices: {
        Row: {
          amount_paid: number;
          balance: number | null;
          buyer_status: Database['public']['Enums']['party_tax_status'] | null;
          cancel_reason: string | null;
          cancelled_at: string | null;
          cancelled_by: string | null;
          converted_from_id: string | null;
          created_at: string;
          created_by: string | null;
          credited_total: number;
          doc_date: string;
          due_date: string | null;
          fbr_environment: string | null;
          fbr_invoice_number: string | null;
          fbr_submitted_at: string | null;
          fiscal_year: number | null;
          grand_total: number;
          id: string;
          kind: Database['public']['Enums']['invoice_kind'];
          notes: string | null;
          number: string | null;
          organization_id: string;
          original_invoice_id: string | null;
          party_id: string;
          party_snapshot: Json | null;
          posted_at: string | null;
          posted_by: string | null;
          price_includes_tax: boolean;
          status: Database['public']['Enums']['invoice_status'];
          supplier_reference: string | null;
          tax_total: number;
          terms: string | null;
          updated_at: string;
          updated_by: string | null;
          value_total: number;
          warehouse_id: string | null;
          withheld_total: number;
          invoice_tax_context: Record<string, unknown> | null;
        };
        ComputedFields: 'invoice_tax_context';
        Insert: {
          amount_paid?: number;
          balance?: never;
          buyer_status?: Database['public']['Enums']['party_tax_status'] | null;
          cancel_reason?: string | null;
          cancelled_at?: string | null;
          cancelled_by?: string | null;
          converted_from_id?: string | null;
          created_at?: string;
          created_by?: string | null;
          credited_total?: number;
          doc_date?: string;
          due_date?: string | null;
          fbr_environment?: string | null;
          fbr_invoice_number?: string | null;
          fbr_submitted_at?: string | null;
          fiscal_year?: number | null;
          grand_total?: number;
          id?: string;
          kind: Database['public']['Enums']['invoice_kind'];
          notes?: string | null;
          number?: string | null;
          organization_id: string;
          original_invoice_id?: string | null;
          party_id: string;
          party_snapshot?: Json | null;
          posted_at?: string | null;
          posted_by?: string | null;
          price_includes_tax?: boolean;
          status?: Database['public']['Enums']['invoice_status'];
          supplier_reference?: string | null;
          tax_total?: number;
          terms?: string | null;
          updated_at?: string;
          updated_by?: string | null;
          value_total?: number;
          warehouse_id?: string | null;
          withheld_total?: number;
        };
        Update: {
          amount_paid?: number;
          balance?: never;
          buyer_status?: Database['public']['Enums']['party_tax_status'] | null;
          cancel_reason?: string | null;
          cancelled_at?: string | null;
          cancelled_by?: string | null;
          converted_from_id?: string | null;
          created_at?: string;
          created_by?: string | null;
          credited_total?: number;
          doc_date?: string;
          due_date?: string | null;
          fbr_environment?: string | null;
          fbr_invoice_number?: string | null;
          fbr_submitted_at?: string | null;
          fiscal_year?: number | null;
          grand_total?: number;
          id?: string;
          kind?: Database['public']['Enums']['invoice_kind'];
          notes?: string | null;
          number?: string | null;
          organization_id?: string;
          original_invoice_id?: string | null;
          party_id?: string;
          party_snapshot?: Json | null;
          posted_at?: string | null;
          posted_by?: string | null;
          price_includes_tax?: boolean;
          status?: Database['public']['Enums']['invoice_status'];
          supplier_reference?: string | null;
          tax_total?: number;
          terms?: string | null;
          updated_at?: string;
          updated_by?: string | null;
          value_total?: number;
          warehouse_id?: string | null;
          withheld_total?: number;
        };
        Relationships: [
          {
            foreignKeyName: 'invoices_organization_id_converted_from_id_fkey';
            columns: ['organization_id', 'converted_from_id'];
            isOneToOne: false;
            referencedRelation: 'deliverable_invoice_list';
            referencedColumns: ['organization_id', 'id'];
          },
          {
            foreignKeyName: 'invoices_organization_id_converted_from_id_fkey';
            columns: ['organization_id', 'converted_from_id'];
            isOneToOne: false;
            referencedRelation: 'invoice_list';
            referencedColumns: ['organization_id', 'id'];
          },
          {
            foreignKeyName: 'invoices_organization_id_converted_from_id_fkey';
            columns: ['organization_id', 'converted_from_id'];
            isOneToOne: false;
            referencedRelation: 'invoices';
            referencedColumns: ['organization_id', 'id'];
          },
          {
            foreignKeyName: 'invoices_organization_id_fkey';
            columns: ['organization_id'];
            isOneToOne: false;
            referencedRelation: 'organizations';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'invoices_organization_id_original_invoice_id_fkey';
            columns: ['organization_id', 'original_invoice_id'];
            isOneToOne: false;
            referencedRelation: 'deliverable_invoice_list';
            referencedColumns: ['organization_id', 'id'];
          },
          {
            foreignKeyName: 'invoices_organization_id_original_invoice_id_fkey';
            columns: ['organization_id', 'original_invoice_id'];
            isOneToOne: false;
            referencedRelation: 'invoice_list';
            referencedColumns: ['organization_id', 'id'];
          },
          {
            foreignKeyName: 'invoices_organization_id_original_invoice_id_fkey';
            columns: ['organization_id', 'original_invoice_id'];
            isOneToOne: false;
            referencedRelation: 'invoices';
            referencedColumns: ['organization_id', 'id'];
          },
          {
            foreignKeyName: 'invoices_organization_id_party_id_fkey';
            columns: ['organization_id', 'party_id'];
            isOneToOne: false;
            referencedRelation: 'parties';
            referencedColumns: ['organization_id', 'id'];
          },
          {
            foreignKeyName: 'invoices_organization_id_warehouse_id_fkey';
            columns: ['organization_id', 'warehouse_id'];
            isOneToOne: false;
            referencedRelation: 'warehouses';
            referencedColumns: ['organization_id', 'id'];
          },
        ];
      };
      organization_members: {
        Row: {
          created_at: string;
          created_by: string | null;
          id: string;
          organization_id: string;
          role: Database['public']['Enums']['org_role'];
          status: Database['public']['Enums']['member_status'];
          updated_at: string;
          updated_by: string | null;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by?: string | null;
          id?: string;
          organization_id: string;
          role: Database['public']['Enums']['org_role'];
          status?: Database['public']['Enums']['member_status'];
          updated_at?: string;
          updated_by?: string | null;
          user_id: string;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          id?: string;
          organization_id?: string;
          role?: Database['public']['Enums']['org_role'];
          status?: Database['public']['Enums']['member_status'];
          updated_at?: string;
          updated_by?: string | null;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'organization_members_organization_id_fkey';
            columns: ['organization_id'];
            isOneToOne: false;
            referencedRelation: 'organizations';
            referencedColumns: ['id'];
          },
        ];
      };
      organizations: {
        Row: {
          address: NonNullable<Json>;
          allow_negative_stock: boolean;
          created_at: string;
          created_by: string | null;
          currency_code: string;
          deleted_at: string | null;
          fiscal_year_start_month: number;
          id: string;
          invoice_prefix: string;
          legal_name: string | null;
          locale: string;
          logo_path: string | null;
          name: string;
          ntn: string | null;
          onboarding_completed: boolean;
          plan_id: string;
          settings: NonNullable<Json>;
          slug: string;
          status: Database['public']['Enums']['org_status'];
          strn: string | null;
          timezone: string;
          updated_at: string;
          updated_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          address?: NonNullable<Json>;
          allow_negative_stock?: boolean;
          created_at?: string;
          created_by?: string | null;
          currency_code?: string;
          deleted_at?: string | null;
          fiscal_year_start_month?: number;
          id?: string;
          invoice_prefix?: string;
          legal_name?: string | null;
          locale?: string;
          logo_path?: string | null;
          name: string;
          ntn?: string | null;
          onboarding_completed?: boolean;
          plan_id: string;
          settings?: NonNullable<Json>;
          slug: string;
          status?: Database['public']['Enums']['org_status'];
          strn?: string | null;
          timezone?: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          address?: NonNullable<Json>;
          allow_negative_stock?: boolean;
          created_at?: string;
          created_by?: string | null;
          currency_code?: string;
          deleted_at?: string | null;
          fiscal_year_start_month?: number;
          id?: string;
          invoice_prefix?: string;
          legal_name?: string | null;
          locale?: string;
          logo_path?: string | null;
          name?: string;
          ntn?: string | null;
          onboarding_completed?: boolean;
          plan_id?: string;
          settings?: NonNullable<Json>;
          slug?: string;
          status?: Database['public']['Enums']['org_status'];
          strn?: string | null;
          timezone?: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'organizations_plan_id_fkey';
            columns: ['plan_id'];
            isOneToOne: false;
            referencedRelation: 'plans';
            referencedColumns: ['id'];
          },
        ];
      };
      parties: {
        Row: {
          address: NonNullable<Json>;
          archived_at: string | null;
          cnic: string | null;
          code: string | null;
          contact_person: string | null;
          created_at: string;
          created_by: string | null;
          credit_limit: number | null;
          email: string | null;
          id: string;
          is_customer: boolean;
          is_supplier: boolean;
          legal_name: string | null;
          name: string;
          notes: string | null;
          ntn: string | null;
          opening_balance: number;
          opening_balance_date: string | null;
          opening_balance_direction: Database['public']['Enums']['balance_direction'];
          organization_id: string;
          payment_terms_days: number;
          phone: string | null;
          strn: string | null;
          tax_status: Database['public']['Enums']['party_tax_status'];
          updated_at: string;
          updated_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          address?: NonNullable<Json>;
          archived_at?: string | null;
          cnic?: string | null;
          code?: string | null;
          contact_person?: string | null;
          created_at?: string;
          created_by?: string | null;
          credit_limit?: number | null;
          email?: string | null;
          id?: string;
          is_customer?: boolean;
          is_supplier?: boolean;
          legal_name?: string | null;
          name: string;
          notes?: string | null;
          ntn?: string | null;
          opening_balance?: number;
          opening_balance_date?: string | null;
          opening_balance_direction?: Database['public']['Enums']['balance_direction'];
          organization_id: string;
          payment_terms_days?: number;
          phone?: string | null;
          strn?: string | null;
          tax_status?: Database['public']['Enums']['party_tax_status'];
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          address?: NonNullable<Json>;
          archived_at?: string | null;
          cnic?: string | null;
          code?: string | null;
          contact_person?: string | null;
          created_at?: string;
          created_by?: string | null;
          credit_limit?: number | null;
          email?: string | null;
          id?: string;
          is_customer?: boolean;
          is_supplier?: boolean;
          legal_name?: string | null;
          name?: string;
          notes?: string | null;
          ntn?: string | null;
          opening_balance?: number;
          opening_balance_date?: string | null;
          opening_balance_direction?: Database['public']['Enums']['balance_direction'];
          organization_id?: string;
          payment_terms_days?: number;
          phone?: string | null;
          strn?: string | null;
          tax_status?: Database['public']['Enums']['party_tax_status'];
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'parties_organization_id_fkey';
            columns: ['organization_id'];
            isOneToOne: false;
            referencedRelation: 'organizations';
            referencedColumns: ['id'];
          },
        ];
      };
      payment_allocations: {
        Row: {
          amount: number;
          created_at: string;
          created_by: string | null;
          id: string;
          invoice_id: string;
          organization_id: string;
          payment_id: string;
        };
        ComputedFields: never;
        Insert: {
          amount: number;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          invoice_id: string;
          organization_id: string;
          payment_id: string;
        };
        Update: {
          amount?: number;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          invoice_id?: string;
          organization_id?: string;
          payment_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'payment_allocations_organization_id_fkey';
            columns: ['organization_id'];
            isOneToOne: false;
            referencedRelation: 'organizations';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'payment_allocations_organization_id_invoice_id_fkey';
            columns: ['organization_id', 'invoice_id'];
            isOneToOne: false;
            referencedRelation: 'deliverable_invoice_list';
            referencedColumns: ['organization_id', 'id'];
          },
          {
            foreignKeyName: 'payment_allocations_organization_id_invoice_id_fkey';
            columns: ['organization_id', 'invoice_id'];
            isOneToOne: false;
            referencedRelation: 'invoice_list';
            referencedColumns: ['organization_id', 'id'];
          },
          {
            foreignKeyName: 'payment_allocations_organization_id_invoice_id_fkey';
            columns: ['organization_id', 'invoice_id'];
            isOneToOne: false;
            referencedRelation: 'invoices';
            referencedColumns: ['organization_id', 'id'];
          },
          {
            foreignKeyName: 'payment_allocations_organization_id_payment_id_fkey';
            columns: ['organization_id', 'payment_id'];
            isOneToOne: false;
            referencedRelation: 'payment_list';
            referencedColumns: ['organization_id', 'id'];
          },
          {
            foreignKeyName: 'payment_allocations_organization_id_payment_id_fkey';
            columns: ['organization_id', 'payment_id'];
            isOneToOne: false;
            referencedRelation: 'payments';
            referencedColumns: ['organization_id', 'id'];
          },
        ];
      };
      payments: {
        Row: {
          allocated_total: number;
          amount: number;
          bank_account: string | null;
          created_at: string;
          created_by: string | null;
          direction: Database['public']['Enums']['payment_direction'];
          fiscal_year: number;
          id: string;
          method: Database['public']['Enums']['payment_method'];
          notes: string | null;
          number: string;
          organization_id: string;
          party_id: string;
          payment_date: string;
          reference: string | null;
          status: Database['public']['Enums']['payment_status'];
          unallocated: number | null;
          updated_at: string;
          updated_by: string | null;
          void_reason: string | null;
          voided_at: string | null;
          voided_by: string | null;
          withheld_amount: number;
        };
        ComputedFields: never;
        Insert: {
          allocated_total?: number;
          amount?: number;
          bank_account?: string | null;
          created_at?: string;
          created_by?: string | null;
          direction: Database['public']['Enums']['payment_direction'];
          fiscal_year: number;
          id?: string;
          method?: Database['public']['Enums']['payment_method'];
          notes?: string | null;
          number: string;
          organization_id: string;
          party_id: string;
          payment_date: string;
          reference?: string | null;
          status?: Database['public']['Enums']['payment_status'];
          unallocated?: never;
          updated_at?: string;
          updated_by?: string | null;
          void_reason?: string | null;
          voided_at?: string | null;
          voided_by?: string | null;
          withheld_amount?: number;
        };
        Update: {
          allocated_total?: number;
          amount?: number;
          bank_account?: string | null;
          created_at?: string;
          created_by?: string | null;
          direction?: Database['public']['Enums']['payment_direction'];
          fiscal_year?: number;
          id?: string;
          method?: Database['public']['Enums']['payment_method'];
          notes?: string | null;
          number?: string;
          organization_id?: string;
          party_id?: string;
          payment_date?: string;
          reference?: string | null;
          status?: Database['public']['Enums']['payment_status'];
          unallocated?: never;
          updated_at?: string;
          updated_by?: string | null;
          void_reason?: string | null;
          voided_at?: string | null;
          voided_by?: string | null;
          withheld_amount?: number;
        };
        Relationships: [
          {
            foreignKeyName: 'payments_organization_id_fkey';
            columns: ['organization_id'];
            isOneToOne: false;
            referencedRelation: 'organizations';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'payments_organization_id_party_id_fkey';
            columns: ['organization_id', 'party_id'];
            isOneToOne: false;
            referencedRelation: 'parties';
            referencedColumns: ['organization_id', 'id'];
          },
        ];
      };
      plans: {
        Row: {
          code: string;
          created_at: string;
          created_by: string | null;
          id: string;
          is_default: boolean;
          max_invoices_per_month: number;
          max_products: number;
          max_storage_mb: number;
          max_users: number;
          name: string;
          updated_at: string;
          updated_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          code: string;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          is_default?: boolean;
          max_invoices_per_month: number;
          max_products: number;
          max_storage_mb: number;
          max_users: number;
          name: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          code?: string;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          is_default?: boolean;
          max_invoices_per_month?: number;
          max_products?: number;
          max_storage_mb?: number;
          max_users?: number;
          name?: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [];
      };
      platform_admins: {
        Row: {
          created_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      product_costs: {
        Row: {
          avg_cost: number;
          organization_id: string;
          product_id: string;
          qty_on_hand: number;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          avg_cost?: number;
          organization_id: string;
          product_id: string;
          qty_on_hand?: number;
          updated_at?: string;
        };
        Update: {
          avg_cost?: number;
          organization_id?: string;
          product_id?: string;
          qty_on_hand?: number;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'product_costs_organization_id_product_id_fkey';
            columns: ['organization_id', 'product_id'];
            isOneToOne: false;
            referencedRelation: 'product_list';
            referencedColumns: ['organization_id', 'id'];
          },
          {
            foreignKeyName: 'product_costs_organization_id_product_id_fkey';
            columns: ['organization_id', 'product_id'];
            isOneToOne: false;
            referencedRelation: 'products';
            referencedColumns: ['organization_id', 'id'];
          },
        ];
      };
      product_units: {
        Row: {
          barcode: string | null;
          created_at: string;
          created_by: string | null;
          factor: number;
          id: string;
          is_base: boolean;
          is_default_purchase: boolean;
          is_default_sale: boolean;
          organization_id: string;
          product_id: string;
          purchase_rate: number | null;
          sale_rate: number | null;
          unit_id: string;
          updated_at: string;
          updated_by: string | null;
          volume_l: number | null;
          weight_kg: number | null;
        };
        ComputedFields: never;
        Insert: {
          barcode?: string | null;
          created_at?: string;
          created_by?: string | null;
          factor: number;
          id?: string;
          is_base?: boolean;
          is_default_purchase?: boolean;
          is_default_sale?: boolean;
          organization_id: string;
          product_id: string;
          purchase_rate?: number | null;
          sale_rate?: number | null;
          unit_id: string;
          updated_at?: string;
          updated_by?: string | null;
          volume_l?: number | null;
          weight_kg?: number | null;
        };
        Update: {
          barcode?: string | null;
          created_at?: string;
          created_by?: string | null;
          factor?: number;
          id?: string;
          is_base?: boolean;
          is_default_purchase?: boolean;
          is_default_sale?: boolean;
          organization_id?: string;
          product_id?: string;
          purchase_rate?: number | null;
          sale_rate?: number | null;
          unit_id?: string;
          updated_at?: string;
          updated_by?: string | null;
          volume_l?: number | null;
          weight_kg?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: 'product_units_organization_id_product_id_fkey';
            columns: ['organization_id', 'product_id'];
            isOneToOne: false;
            referencedRelation: 'product_list';
            referencedColumns: ['organization_id', 'id'];
          },
          {
            foreignKeyName: 'product_units_organization_id_product_id_fkey';
            columns: ['organization_id', 'product_id'];
            isOneToOne: false;
            referencedRelation: 'products';
            referencedColumns: ['organization_id', 'id'];
          },
          {
            foreignKeyName: 'product_units_organization_id_unit_id_fkey';
            columns: ['organization_id', 'unit_id'];
            isOneToOne: false;
            referencedRelation: 'units';
            referencedColumns: ['organization_id', 'id'];
          },
        ];
      };
      production_order_costs: {
        Row: {
          amount: number;
          created_at: string;
          created_by: string | null;
          description: string;
          id: string;
          line_no: number;
          order_id: string;
          organization_id: string;
          updated_at: string;
          updated_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          amount: number;
          created_at?: string;
          created_by?: string | null;
          description: string;
          id?: string;
          line_no: number;
          order_id: string;
          organization_id: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          amount?: number;
          created_at?: string;
          created_by?: string | null;
          description?: string;
          id?: string;
          line_no?: number;
          order_id?: string;
          organization_id?: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'production_order_costs_organization_id_order_id_fkey';
            columns: ['organization_id', 'order_id'];
            isOneToOne: false;
            referencedRelation: 'production_order_list';
            referencedColumns: ['organization_id', 'id'];
          },
          {
            foreignKeyName: 'production_order_costs_organization_id_order_id_fkey';
            columns: ['organization_id', 'order_id'];
            isOneToOne: false;
            referencedRelation: 'production_orders';
            referencedColumns: ['organization_id', 'id'];
          },
        ];
      };
      production_order_lines: {
        Row: {
          cost: number | null;
          created_at: string;
          created_by: string | null;
          id: string;
          line_no: number;
          order_id: string;
          organization_id: string;
          planned_qty: number | null;
          product_id: string;
          qty: number;
          qty_base: number;
          unit_cost: number | null;
          unit_factor: number;
          unit_id: string;
          updated_at: string;
          updated_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          cost?: number | null;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          line_no: number;
          order_id: string;
          organization_id: string;
          planned_qty?: number | null;
          product_id: string;
          qty: number;
          qty_base: number;
          unit_cost?: number | null;
          unit_factor: number;
          unit_id: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          cost?: number | null;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          line_no?: number;
          order_id?: string;
          organization_id?: string;
          planned_qty?: number | null;
          product_id?: string;
          qty?: number;
          qty_base?: number;
          unit_cost?: number | null;
          unit_factor?: number;
          unit_id?: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'production_order_lines_organization_id_order_id_fkey';
            columns: ['organization_id', 'order_id'];
            isOneToOne: false;
            referencedRelation: 'production_order_list';
            referencedColumns: ['organization_id', 'id'];
          },
          {
            foreignKeyName: 'production_order_lines_organization_id_order_id_fkey';
            columns: ['organization_id', 'order_id'];
            isOneToOne: false;
            referencedRelation: 'production_orders';
            referencedColumns: ['organization_id', 'id'];
          },
          {
            foreignKeyName: 'production_order_lines_organization_id_product_id_fkey';
            columns: ['organization_id', 'product_id'];
            isOneToOne: false;
            referencedRelation: 'product_list';
            referencedColumns: ['organization_id', 'id'];
          },
          {
            foreignKeyName: 'production_order_lines_organization_id_product_id_fkey';
            columns: ['organization_id', 'product_id'];
            isOneToOne: false;
            referencedRelation: 'products';
            referencedColumns: ['organization_id', 'id'];
          },
          {
            foreignKeyName: 'production_order_lines_organization_id_unit_id_fkey';
            columns: ['organization_id', 'unit_id'];
            isOneToOne: false;
            referencedRelation: 'units';
            referencedColumns: ['organization_id', 'id'];
          },
        ];
      };
      production_orders: {
        Row: {
          completed_at: string | null;
          completed_by: string | null;
          created_at: string;
          created_by: string | null;
          doc_date: string;
          extra_cost: number;
          id: string;
          material_cost: number | null;
          notes: string | null;
          number: string | null;
          organization_id: string;
          output_qty: number;
          output_unit_id: string;
          product_id: string;
          qty_base: number;
          recipe_id: string;
          reverse_date: string | null;
          reverse_reason: string | null;
          reversed_at: string | null;
          reversed_by: string | null;
          status: Database['public']['Enums']['production_status'];
          total_cost: number | null;
          unit_cost: number | null;
          unit_factor: number;
          updated_at: string;
          updated_by: string | null;
          warehouse_id: string;
        };
        ComputedFields: never;
        Insert: {
          completed_at?: string | null;
          completed_by?: string | null;
          created_at?: string;
          created_by?: string | null;
          doc_date: string;
          extra_cost?: number;
          id?: string;
          material_cost?: number | null;
          notes?: string | null;
          number?: string | null;
          organization_id: string;
          output_qty: number;
          output_unit_id: string;
          product_id: string;
          qty_base: number;
          recipe_id: string;
          reverse_date?: string | null;
          reverse_reason?: string | null;
          reversed_at?: string | null;
          reversed_by?: string | null;
          status?: Database['public']['Enums']['production_status'];
          total_cost?: number | null;
          unit_cost?: number | null;
          unit_factor: number;
          updated_at?: string;
          updated_by?: string | null;
          warehouse_id: string;
        };
        Update: {
          completed_at?: string | null;
          completed_by?: string | null;
          created_at?: string;
          created_by?: string | null;
          doc_date?: string;
          extra_cost?: number;
          id?: string;
          material_cost?: number | null;
          notes?: string | null;
          number?: string | null;
          organization_id?: string;
          output_qty?: number;
          output_unit_id?: string;
          product_id?: string;
          qty_base?: number;
          recipe_id?: string;
          reverse_date?: string | null;
          reverse_reason?: string | null;
          reversed_at?: string | null;
          reversed_by?: string | null;
          status?: Database['public']['Enums']['production_status'];
          total_cost?: number | null;
          unit_cost?: number | null;
          unit_factor?: number;
          updated_at?: string;
          updated_by?: string | null;
          warehouse_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'production_orders_organization_id_fkey';
            columns: ['organization_id'];
            isOneToOne: false;
            referencedRelation: 'organizations';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'production_orders_organization_id_output_unit_id_fkey';
            columns: ['organization_id', 'output_unit_id'];
            isOneToOne: false;
            referencedRelation: 'units';
            referencedColumns: ['organization_id', 'id'];
          },
          {
            foreignKeyName: 'production_orders_organization_id_product_id_fkey';
            columns: ['organization_id', 'product_id'];
            isOneToOne: false;
            referencedRelation: 'product_list';
            referencedColumns: ['organization_id', 'id'];
          },
          {
            foreignKeyName: 'production_orders_organization_id_product_id_fkey';
            columns: ['organization_id', 'product_id'];
            isOneToOne: false;
            referencedRelation: 'products';
            referencedColumns: ['organization_id', 'id'];
          },
          {
            foreignKeyName: 'production_orders_organization_id_recipe_id_fkey';
            columns: ['organization_id', 'recipe_id'];
            isOneToOne: false;
            referencedRelation: 'recipe_list';
            referencedColumns: ['organization_id', 'id'];
          },
          {
            foreignKeyName: 'production_orders_organization_id_recipe_id_fkey';
            columns: ['organization_id', 'recipe_id'];
            isOneToOne: false;
            referencedRelation: 'recipes';
            referencedColumns: ['organization_id', 'id'];
          },
          {
            foreignKeyName: 'production_orders_organization_id_warehouse_id_fkey';
            columns: ['organization_id', 'warehouse_id'];
            isOneToOne: false;
            referencedRelation: 'warehouses';
            referencedColumns: ['organization_id', 'id'];
          },
        ];
      };
      products: {
        Row: {
          archived_at: string | null;
          barcode: string | null;
          base_unit_id: string;
          brand_id: string | null;
          category_id: string | null;
          created_at: string;
          created_by: string | null;
          description: string | null;
          hs_code_id: string | null;
          id: string;
          image_path: string | null;
          name: string;
          organization_id: string;
          purchase_rate: number;
          reorder_level: number;
          retail_price: number | null;
          sale_rate: number;
          sku: string;
          tax_category: Database['public']['Enums']['tax_category'];
          track_inventory: boolean;
          updated_at: string;
          updated_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          archived_at?: string | null;
          barcode?: string | null;
          base_unit_id: string;
          brand_id?: string | null;
          category_id?: string | null;
          created_at?: string;
          created_by?: string | null;
          description?: string | null;
          hs_code_id?: string | null;
          id?: string;
          image_path?: string | null;
          name: string;
          organization_id: string;
          purchase_rate?: number;
          reorder_level?: number;
          retail_price?: number | null;
          sale_rate?: number;
          sku: string;
          tax_category?: Database['public']['Enums']['tax_category'];
          track_inventory?: boolean;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          archived_at?: string | null;
          barcode?: string | null;
          base_unit_id?: string;
          brand_id?: string | null;
          category_id?: string | null;
          created_at?: string;
          created_by?: string | null;
          description?: string | null;
          hs_code_id?: string | null;
          id?: string;
          image_path?: string | null;
          name?: string;
          organization_id?: string;
          purchase_rate?: number;
          reorder_level?: number;
          retail_price?: number | null;
          sale_rate?: number;
          sku?: string;
          tax_category?: Database['public']['Enums']['tax_category'];
          track_inventory?: boolean;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'products_organization_id_base_unit_id_fkey';
            columns: ['organization_id', 'base_unit_id'];
            isOneToOne: false;
            referencedRelation: 'units';
            referencedColumns: ['organization_id', 'id'];
          },
          {
            foreignKeyName: 'products_organization_id_brand_id_fkey';
            columns: ['organization_id', 'brand_id'];
            isOneToOne: false;
            referencedRelation: 'brands';
            referencedColumns: ['organization_id', 'id'];
          },
          {
            foreignKeyName: 'products_organization_id_category_id_fkey';
            columns: ['organization_id', 'category_id'];
            isOneToOne: false;
            referencedRelation: 'categories';
            referencedColumns: ['organization_id', 'id'];
          },
          {
            foreignKeyName: 'products_organization_id_fkey';
            columns: ['organization_id'];
            isOneToOne: false;
            referencedRelation: 'organizations';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'products_organization_id_hs_code_id_fkey';
            columns: ['organization_id', 'hs_code_id'];
            isOneToOne: false;
            referencedRelation: 'hs_codes';
            referencedColumns: ['organization_id', 'id'];
          },
        ];
      };
      profiles: {
        Row: {
          avatar_path: string | null;
          created_at: string;
          created_by: string | null;
          full_name: string | null;
          id: string;
          last_active_org_id: string | null;
          updated_at: string;
          updated_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          avatar_path?: string | null;
          created_at?: string;
          created_by?: string | null;
          full_name?: string | null;
          id: string;
          last_active_org_id?: string | null;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          avatar_path?: string | null;
          created_at?: string;
          created_by?: string | null;
          full_name?: string | null;
          id?: string;
          last_active_org_id?: string | null;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'profiles_last_active_org_id_fkey';
            columns: ['last_active_org_id'];
            isOneToOne: false;
            referencedRelation: 'organizations';
            referencedColumns: ['id'];
          },
        ];
      };
      recipe_lines: {
        Row: {
          created_at: string;
          created_by: string | null;
          id: string;
          line_no: number;
          notes: string | null;
          organization_id: string;
          product_id: string;
          qty: number;
          qty_base: number;
          recipe_id: string;
          unit_factor: number;
          unit_id: string;
          updated_at: string;
          updated_by: string | null;
          wastage_pct: number;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by?: string | null;
          id?: string;
          line_no: number;
          notes?: string | null;
          organization_id: string;
          product_id: string;
          qty: number;
          qty_base: number;
          recipe_id: string;
          unit_factor: number;
          unit_id: string;
          updated_at?: string;
          updated_by?: string | null;
          wastage_pct?: number;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          id?: string;
          line_no?: number;
          notes?: string | null;
          organization_id?: string;
          product_id?: string;
          qty?: number;
          qty_base?: number;
          recipe_id?: string;
          unit_factor?: number;
          unit_id?: string;
          updated_at?: string;
          updated_by?: string | null;
          wastage_pct?: number;
        };
        Relationships: [
          {
            foreignKeyName: 'recipe_lines_organization_id_product_id_fkey';
            columns: ['organization_id', 'product_id'];
            isOneToOne: false;
            referencedRelation: 'product_list';
            referencedColumns: ['organization_id', 'id'];
          },
          {
            foreignKeyName: 'recipe_lines_organization_id_product_id_fkey';
            columns: ['organization_id', 'product_id'];
            isOneToOne: false;
            referencedRelation: 'products';
            referencedColumns: ['organization_id', 'id'];
          },
          {
            foreignKeyName: 'recipe_lines_organization_id_recipe_id_fkey';
            columns: ['organization_id', 'recipe_id'];
            isOneToOne: false;
            referencedRelation: 'recipe_list';
            referencedColumns: ['organization_id', 'id'];
          },
          {
            foreignKeyName: 'recipe_lines_organization_id_recipe_id_fkey';
            columns: ['organization_id', 'recipe_id'];
            isOneToOne: false;
            referencedRelation: 'recipes';
            referencedColumns: ['organization_id', 'id'];
          },
          {
            foreignKeyName: 'recipe_lines_organization_id_unit_id_fkey';
            columns: ['organization_id', 'unit_id'];
            isOneToOne: false;
            referencedRelation: 'units';
            referencedColumns: ['organization_id', 'id'];
          },
        ];
      };
      recipes: {
        Row: {
          created_at: string;
          created_by: string | null;
          id: string;
          is_active: boolean;
          notes: string | null;
          organization_id: string;
          output_factor: number;
          output_qty: number;
          output_qty_base: number;
          output_unit_id: string;
          product_id: string;
          updated_at: string;
          updated_by: string | null;
          version: number;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by?: string | null;
          id?: string;
          is_active?: boolean;
          notes?: string | null;
          organization_id: string;
          output_factor: number;
          output_qty: number;
          output_qty_base: number;
          output_unit_id: string;
          product_id: string;
          updated_at?: string;
          updated_by?: string | null;
          version?: number;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          id?: string;
          is_active?: boolean;
          notes?: string | null;
          organization_id?: string;
          output_factor?: number;
          output_qty?: number;
          output_qty_base?: number;
          output_unit_id?: string;
          product_id?: string;
          updated_at?: string;
          updated_by?: string | null;
          version?: number;
        };
        Relationships: [
          {
            foreignKeyName: 'recipes_organization_id_fkey';
            columns: ['organization_id'];
            isOneToOne: false;
            referencedRelation: 'organizations';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'recipes_organization_id_output_unit_id_fkey';
            columns: ['organization_id', 'output_unit_id'];
            isOneToOne: false;
            referencedRelation: 'units';
            referencedColumns: ['organization_id', 'id'];
          },
          {
            foreignKeyName: 'recipes_organization_id_product_id_fkey';
            columns: ['organization_id', 'product_id'];
            isOneToOne: false;
            referencedRelation: 'product_list';
            referencedColumns: ['organization_id', 'id'];
          },
          {
            foreignKeyName: 'recipes_organization_id_product_id_fkey';
            columns: ['organization_id', 'product_id'];
            isOneToOne: false;
            referencedRelation: 'products';
            referencedColumns: ['organization_id', 'id'];
          },
        ];
      };
      stock_levels: {
        Row: {
          organization_id: string;
          product_id: string;
          qty: number;
          updated_at: string;
          warehouse_id: string;
        };
        ComputedFields: never;
        Insert: {
          organization_id: string;
          product_id: string;
          qty?: number;
          updated_at?: string;
          warehouse_id: string;
        };
        Update: {
          organization_id?: string;
          product_id?: string;
          qty?: number;
          updated_at?: string;
          warehouse_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'stock_levels_organization_id_product_id_fkey';
            columns: ['organization_id', 'product_id'];
            isOneToOne: false;
            referencedRelation: 'product_list';
            referencedColumns: ['organization_id', 'id'];
          },
          {
            foreignKeyName: 'stock_levels_organization_id_product_id_fkey';
            columns: ['organization_id', 'product_id'];
            isOneToOne: false;
            referencedRelation: 'products';
            referencedColumns: ['organization_id', 'id'];
          },
          {
            foreignKeyName: 'stock_levels_organization_id_warehouse_id_fkey';
            columns: ['organization_id', 'warehouse_id'];
            isOneToOne: false;
            referencedRelation: 'warehouses';
            referencedColumns: ['organization_id', 'id'];
          },
        ];
      };
      stock_movement_costs: {
        Row: {
          movement_id: string;
          organization_id: string;
          unit_cost: number | null;
        };
        ComputedFields: never;
        Insert: {
          movement_id: string;
          organization_id: string;
          unit_cost?: number | null;
        };
        Update: {
          movement_id?: string;
          organization_id?: string;
          unit_cost?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: 'stock_movement_costs_movement_id_fkey';
            columns: ['movement_id'];
            isOneToOne: true;
            referencedRelation: 'stock_movement_list';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'stock_movement_costs_movement_id_fkey';
            columns: ['movement_id'];
            isOneToOne: true;
            referencedRelation: 'stock_movements';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'stock_movement_costs_organization_id_fkey';
            columns: ['organization_id'];
            isOneToOne: false;
            referencedRelation: 'organizations';
            referencedColumns: ['id'];
          },
        ];
      };
      stock_movements: {
        Row: {
          created_at: string;
          created_by: string | null;
          id: string;
          movement_date: string;
          movement_type: Database['public']['Enums']['stock_movement_type'];
          organization_id: string;
          product_id: string;
          qty: number;
          reason: string | null;
          reference_id: string | null;
          reference_type: string | null;
          transfer_group: string | null;
          unit_cost: number | null;
          warehouse_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by?: string | null;
          id?: string;
          movement_date?: string;
          movement_type: Database['public']['Enums']['stock_movement_type'];
          organization_id: string;
          product_id: string;
          qty: number;
          reason?: string | null;
          reference_id?: string | null;
          reference_type?: string | null;
          transfer_group?: string | null;
          unit_cost?: number | null;
          warehouse_id: string;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          id?: string;
          movement_date?: string;
          movement_type?: Database['public']['Enums']['stock_movement_type'];
          organization_id?: string;
          product_id?: string;
          qty?: number;
          reason?: string | null;
          reference_id?: string | null;
          reference_type?: string | null;
          transfer_group?: string | null;
          unit_cost?: number | null;
          warehouse_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'stock_movements_organization_id_product_id_fkey';
            columns: ['organization_id', 'product_id'];
            isOneToOne: false;
            referencedRelation: 'product_list';
            referencedColumns: ['organization_id', 'id'];
          },
          {
            foreignKeyName: 'stock_movements_organization_id_product_id_fkey';
            columns: ['organization_id', 'product_id'];
            isOneToOne: false;
            referencedRelation: 'products';
            referencedColumns: ['organization_id', 'id'];
          },
          {
            foreignKeyName: 'stock_movements_organization_id_warehouse_id_fkey';
            columns: ['organization_id', 'warehouse_id'];
            isOneToOne: false;
            referencedRelation: 'warehouses';
            referencedColumns: ['organization_id', 'id'];
          },
        ];
      };
      tax_rules: {
        Row: {
          amount_per_unit: number | null;
          buyer_status: Database['public']['Enums']['party_tax_status'] | null;
          created_at: string;
          created_by: string | null;
          effective_from: string;
          effective_to: string | null;
          hs_code_id: string | null;
          id: string;
          is_exempt: boolean;
          notes: string | null;
          organization_id: string;
          product_id: string | null;
          rate: number | null;
          tax_category: Database['public']['Enums']['tax_category'] | null;
          tax_type_id: string;
          unit_id: string | null;
          updated_at: string;
          updated_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          amount_per_unit?: number | null;
          buyer_status?: Database['public']['Enums']['party_tax_status'] | null;
          created_at?: string;
          created_by?: string | null;
          effective_from: string;
          effective_to?: string | null;
          hs_code_id?: string | null;
          id?: string;
          is_exempt?: boolean;
          notes?: string | null;
          organization_id: string;
          product_id?: string | null;
          rate?: number | null;
          tax_category?: Database['public']['Enums']['tax_category'] | null;
          tax_type_id: string;
          unit_id?: string | null;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          amount_per_unit?: number | null;
          buyer_status?: Database['public']['Enums']['party_tax_status'] | null;
          created_at?: string;
          created_by?: string | null;
          effective_from?: string;
          effective_to?: string | null;
          hs_code_id?: string | null;
          id?: string;
          is_exempt?: boolean;
          notes?: string | null;
          organization_id?: string;
          product_id?: string | null;
          rate?: number | null;
          tax_category?: Database['public']['Enums']['tax_category'] | null;
          tax_type_id?: string;
          unit_id?: string | null;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'tax_rules_organization_id_hs_code_id_fkey';
            columns: ['organization_id', 'hs_code_id'];
            isOneToOne: false;
            referencedRelation: 'hs_codes';
            referencedColumns: ['organization_id', 'id'];
          },
          {
            foreignKeyName: 'tax_rules_organization_id_product_id_fkey';
            columns: ['organization_id', 'product_id'];
            isOneToOne: false;
            referencedRelation: 'product_list';
            referencedColumns: ['organization_id', 'id'];
          },
          {
            foreignKeyName: 'tax_rules_organization_id_product_id_fkey';
            columns: ['organization_id', 'product_id'];
            isOneToOne: false;
            referencedRelation: 'products';
            referencedColumns: ['organization_id', 'id'];
          },
          {
            foreignKeyName: 'tax_rules_organization_id_tax_type_id_fkey';
            columns: ['organization_id', 'tax_type_id'];
            isOneToOne: false;
            referencedRelation: 'tax_types';
            referencedColumns: ['organization_id', 'id'];
          },
          {
            foreignKeyName: 'tax_rules_organization_id_unit_id_fkey';
            columns: ['organization_id', 'unit_id'];
            isOneToOne: false;
            referencedRelation: 'units';
            referencedColumns: ['organization_id', 'id'];
          },
        ];
      };
      tax_types: {
        Row: {
          applies_to: Database['public']['Enums']['tax_applies_to'];
          code: string;
          created_at: string;
          created_by: string | null;
          description: string | null;
          id: string;
          in_base: boolean;
          is_active: boolean;
          kind: Database['public']['Enums']['tax_kind'];
          name: string;
          on_gross: boolean;
          organization_id: string;
          sort_order: number;
          treatment: Database['public']['Enums']['tax_treatment'];
          updated_at: string;
          updated_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          applies_to?: Database['public']['Enums']['tax_applies_to'];
          code: string;
          created_at?: string;
          created_by?: string | null;
          description?: string | null;
          id?: string;
          in_base?: boolean;
          is_active?: boolean;
          kind: Database['public']['Enums']['tax_kind'];
          name: string;
          on_gross?: boolean;
          organization_id: string;
          sort_order?: number;
          treatment?: Database['public']['Enums']['tax_treatment'];
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          applies_to?: Database['public']['Enums']['tax_applies_to'];
          code?: string;
          created_at?: string;
          created_by?: string | null;
          description?: string | null;
          id?: string;
          in_base?: boolean;
          is_active?: boolean;
          kind?: Database['public']['Enums']['tax_kind'];
          name?: string;
          on_gross?: boolean;
          organization_id?: string;
          sort_order?: number;
          treatment?: Database['public']['Enums']['tax_treatment'];
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'tax_types_organization_id_fkey';
            columns: ['organization_id'];
            isOneToOne: false;
            referencedRelation: 'organizations';
            referencedColumns: ['id'];
          },
        ];
      };
      trip_expenses: {
        Row: {
          amount: number;
          category: string;
          created_at: string;
          created_by: string | null;
          description: string | null;
          id: string;
          line_no: number;
          liters: number | null;
          organization_id: string;
          trip_id: string;
          updated_at: string;
          updated_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          amount: number;
          category: string;
          created_at?: string;
          created_by?: string | null;
          description?: string | null;
          id?: string;
          line_no: number;
          liters?: number | null;
          organization_id: string;
          trip_id: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          amount?: number;
          category?: string;
          created_at?: string;
          created_by?: string | null;
          description?: string | null;
          id?: string;
          line_no?: number;
          liters?: number | null;
          organization_id?: string;
          trip_id?: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'trip_expenses_organization_id_trip_id_fkey';
            columns: ['organization_id', 'trip_id'];
            isOneToOne: false;
            referencedRelation: 'trip_list';
            referencedColumns: ['organization_id', 'id'];
          },
          {
            foreignKeyName: 'trip_expenses_organization_id_trip_id_fkey';
            columns: ['organization_id', 'trip_id'];
            isOneToOne: false;
            referencedRelation: 'trips';
            referencedColumns: ['organization_id', 'id'];
          },
        ];
      };
      trip_stops: {
        Row: {
          created_at: string;
          created_by: string | null;
          delivered_at: string | null;
          delivery_status: Database['public']['Enums']['delivery_status'];
          id: string;
          invoice_id: string;
          is_active: boolean;
          note: string | null;
          organization_id: string;
          received_by: string | null;
          stop_no: number;
          trip_id: string;
          updated_at: string;
          updated_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by?: string | null;
          delivered_at?: string | null;
          delivery_status?: Database['public']['Enums']['delivery_status'];
          id?: string;
          invoice_id: string;
          is_active?: boolean;
          note?: string | null;
          organization_id: string;
          received_by?: string | null;
          stop_no: number;
          trip_id: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          delivered_at?: string | null;
          delivery_status?: Database['public']['Enums']['delivery_status'];
          id?: string;
          invoice_id?: string;
          is_active?: boolean;
          note?: string | null;
          organization_id?: string;
          received_by?: string | null;
          stop_no?: number;
          trip_id?: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'trip_stops_organization_id_invoice_id_fkey';
            columns: ['organization_id', 'invoice_id'];
            isOneToOne: false;
            referencedRelation: 'deliverable_invoice_list';
            referencedColumns: ['organization_id', 'id'];
          },
          {
            foreignKeyName: 'trip_stops_organization_id_invoice_id_fkey';
            columns: ['organization_id', 'invoice_id'];
            isOneToOne: false;
            referencedRelation: 'invoice_list';
            referencedColumns: ['organization_id', 'id'];
          },
          {
            foreignKeyName: 'trip_stops_organization_id_invoice_id_fkey';
            columns: ['organization_id', 'invoice_id'];
            isOneToOne: false;
            referencedRelation: 'invoices';
            referencedColumns: ['organization_id', 'id'];
          },
          {
            foreignKeyName: 'trip_stops_organization_id_trip_id_fkey';
            columns: ['organization_id', 'trip_id'];
            isOneToOne: false;
            referencedRelation: 'trip_list';
            referencedColumns: ['organization_id', 'id'];
          },
          {
            foreignKeyName: 'trip_stops_organization_id_trip_id_fkey';
            columns: ['organization_id', 'trip_id'];
            isOneToOne: false;
            referencedRelation: 'trips';
            referencedColumns: ['organization_id', 'id'];
          },
        ];
      };
      trips: {
        Row: {
          cancel_reason: string | null;
          cancelled_at: string | null;
          cancelled_by: string | null;
          completed_at: string | null;
          completed_by: string | null;
          created_at: string;
          created_by: string | null;
          dispatched_at: string | null;
          dispatched_by: string | null;
          driver_name: string | null;
          driver_phone: string | null;
          id: string;
          notes: string | null;
          number: string;
          odometer_end: number | null;
          odometer_start: number | null;
          organization_id: string;
          route: string | null;
          status: Database['public']['Enums']['trip_status'];
          trip_date: string;
          updated_at: string;
          updated_by: string | null;
          vehicle_id: string;
          warehouse_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          cancel_reason?: string | null;
          cancelled_at?: string | null;
          cancelled_by?: string | null;
          completed_at?: string | null;
          completed_by?: string | null;
          created_at?: string;
          created_by?: string | null;
          dispatched_at?: string | null;
          dispatched_by?: string | null;
          driver_name?: string | null;
          driver_phone?: string | null;
          id?: string;
          notes?: string | null;
          number: string;
          odometer_end?: number | null;
          odometer_start?: number | null;
          organization_id: string;
          route?: string | null;
          status?: Database['public']['Enums']['trip_status'];
          trip_date: string;
          updated_at?: string;
          updated_by?: string | null;
          vehicle_id: string;
          warehouse_id?: string | null;
        };
        Update: {
          cancel_reason?: string | null;
          cancelled_at?: string | null;
          cancelled_by?: string | null;
          completed_at?: string | null;
          completed_by?: string | null;
          created_at?: string;
          created_by?: string | null;
          dispatched_at?: string | null;
          dispatched_by?: string | null;
          driver_name?: string | null;
          driver_phone?: string | null;
          id?: string;
          notes?: string | null;
          number?: string;
          odometer_end?: number | null;
          odometer_start?: number | null;
          organization_id?: string;
          route?: string | null;
          status?: Database['public']['Enums']['trip_status'];
          trip_date?: string;
          updated_at?: string;
          updated_by?: string | null;
          vehicle_id?: string;
          warehouse_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'trips_organization_id_fkey';
            columns: ['organization_id'];
            isOneToOne: false;
            referencedRelation: 'organizations';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'trips_organization_id_vehicle_id_fkey';
            columns: ['organization_id', 'vehicle_id'];
            isOneToOne: false;
            referencedRelation: 'vehicle_list';
            referencedColumns: ['organization_id', 'id'];
          },
          {
            foreignKeyName: 'trips_organization_id_vehicle_id_fkey';
            columns: ['organization_id', 'vehicle_id'];
            isOneToOne: false;
            referencedRelation: 'vehicles';
            referencedColumns: ['organization_id', 'id'];
          },
          {
            foreignKeyName: 'trips_organization_id_warehouse_id_fkey';
            columns: ['organization_id', 'warehouse_id'];
            isOneToOne: false;
            referencedRelation: 'warehouses';
            referencedColumns: ['organization_id', 'id'];
          },
        ];
      };
      units: {
        Row: {
          archived_at: string | null;
          code: string;
          created_at: string;
          created_by: string | null;
          dimension: Database['public']['Enums']['unit_dimension'];
          factor: number;
          id: string;
          is_system: boolean;
          name: string;
          organization_id: string;
          updated_at: string;
          updated_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          archived_at?: string | null;
          code: string;
          created_at?: string;
          created_by?: string | null;
          dimension: Database['public']['Enums']['unit_dimension'];
          factor: number;
          id?: string;
          is_system?: boolean;
          name: string;
          organization_id: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          archived_at?: string | null;
          code?: string;
          created_at?: string;
          created_by?: string | null;
          dimension?: Database['public']['Enums']['unit_dimension'];
          factor?: number;
          id?: string;
          is_system?: boolean;
          name?: string;
          organization_id?: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'units_organization_id_fkey';
            columns: ['organization_id'];
            isOneToOne: false;
            referencedRelation: 'organizations';
            referencedColumns: ['id'];
          },
        ];
      };
      vehicles: {
        Row: {
          archived_at: string | null;
          capacity_kg: number | null;
          capacity_liters: number | null;
          compartments: number | null;
          created_at: string;
          created_by: string | null;
          driver_name: string | null;
          driver_phone: string | null;
          id: string;
          name: string | null;
          notes: string | null;
          organization_id: string;
          owner_name: string | null;
          ownership: string;
          registration_no: string;
          updated_at: string;
          updated_by: string | null;
          vehicle_type: string;
        };
        ComputedFields: never;
        Insert: {
          archived_at?: string | null;
          capacity_kg?: number | null;
          capacity_liters?: number | null;
          compartments?: number | null;
          created_at?: string;
          created_by?: string | null;
          driver_name?: string | null;
          driver_phone?: string | null;
          id?: string;
          name?: string | null;
          notes?: string | null;
          organization_id: string;
          owner_name?: string | null;
          ownership?: string;
          registration_no: string;
          updated_at?: string;
          updated_by?: string | null;
          vehicle_type?: string;
        };
        Update: {
          archived_at?: string | null;
          capacity_kg?: number | null;
          capacity_liters?: number | null;
          compartments?: number | null;
          created_at?: string;
          created_by?: string | null;
          driver_name?: string | null;
          driver_phone?: string | null;
          id?: string;
          name?: string | null;
          notes?: string | null;
          organization_id?: string;
          owner_name?: string | null;
          ownership?: string;
          registration_no?: string;
          updated_at?: string;
          updated_by?: string | null;
          vehicle_type?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'vehicles_organization_id_fkey';
            columns: ['organization_id'];
            isOneToOne: false;
            referencedRelation: 'organizations';
            referencedColumns: ['id'];
          },
        ];
      };
      warehouses: {
        Row: {
          address: string | null;
          archived_at: string | null;
          code: string;
          created_at: string;
          created_by: string | null;
          id: string;
          is_default: boolean;
          name: string;
          organization_id: string;
          updated_at: string;
          updated_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          address?: string | null;
          archived_at?: string | null;
          code: string;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          is_default?: boolean;
          name: string;
          organization_id: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          address?: string | null;
          archived_at?: string | null;
          code?: string;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          is_default?: boolean;
          name?: string;
          organization_id?: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'warehouses_organization_id_fkey';
            columns: ['organization_id'];
            isOneToOne: false;
            referencedRelation: 'organizations';
            referencedColumns: ['id'];
          },
        ];
      };
    };
    Views: {
      deliverable_invoice_list: {
        Row: {
          city: string | null;
          doc_date: string;
          grand_total: number;
          id: string;
          kg: number | null;
          liters: number | null;
          number: string | null;
          organization_id: string;
          party_id: string;
          party_name: string | null;
          status: Database['public']['Enums']['invoice_status'];
          warehouse_id: string | null;
        };
        ComputedFields: never;
        Relationships: [
          {
            foreignKeyName: 'invoices_organization_id_fkey';
            columns: ['organization_id'];
            isOneToOne: false;
            referencedRelation: 'organizations';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'invoices_organization_id_party_id_fkey';
            columns: ['organization_id', 'party_id'];
            isOneToOne: false;
            referencedRelation: 'parties';
            referencedColumns: ['organization_id', 'id'];
          },
          {
            foreignKeyName: 'invoices_organization_id_warehouse_id_fkey';
            columns: ['organization_id', 'warehouse_id'];
            isOneToOne: false;
            referencedRelation: 'warehouses';
            referencedColumns: ['organization_id', 'id'];
          },
        ];
      };
      invoice_list: {
        Row: {
          amount_paid: number;
          balance: number | null;
          created_at: string;
          credited_total: number;
          doc_date: string;
          due_date: string | null;
          grand_total: number;
          id: string;
          is_overdue: boolean | null;
          kind: Database['public']['Enums']['invoice_kind'];
          line_count: number | null;
          number: string | null;
          organization_id: string;
          original_invoice_id: string | null;
          original_number: string | null;
          party_code: string | null;
          party_id: string;
          party_name: string | null;
          posted_at: string | null;
          status: Database['public']['Enums']['invoice_status'];
          supplier_reference: string | null;
          tax_total: number;
          updated_at: string;
          value_total: number;
          warehouse_id: string | null;
          withheld_total: number;
        };
        ComputedFields: never;
        Relationships: [
          {
            foreignKeyName: 'invoices_organization_id_fkey';
            columns: ['organization_id'];
            isOneToOne: false;
            referencedRelation: 'organizations';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'invoices_organization_id_original_invoice_id_fkey';
            columns: ['organization_id', 'original_invoice_id'];
            isOneToOne: false;
            referencedRelation: 'deliverable_invoice_list';
            referencedColumns: ['organization_id', 'id'];
          },
          {
            foreignKeyName: 'invoices_organization_id_original_invoice_id_fkey';
            columns: ['organization_id', 'original_invoice_id'];
            isOneToOne: false;
            referencedRelation: 'invoice_list';
            referencedColumns: ['organization_id', 'id'];
          },
          {
            foreignKeyName: 'invoices_organization_id_original_invoice_id_fkey';
            columns: ['organization_id', 'original_invoice_id'];
            isOneToOne: false;
            referencedRelation: 'invoices';
            referencedColumns: ['organization_id', 'id'];
          },
          {
            foreignKeyName: 'invoices_organization_id_party_id_fkey';
            columns: ['organization_id', 'party_id'];
            isOneToOne: false;
            referencedRelation: 'parties';
            referencedColumns: ['organization_id', 'id'];
          },
          {
            foreignKeyName: 'invoices_organization_id_warehouse_id_fkey';
            columns: ['organization_id', 'warehouse_id'];
            isOneToOne: false;
            referencedRelation: 'warehouses';
            referencedColumns: ['organization_id', 'id'];
          },
        ];
      };
      invoice_load: {
        Row: {
          invoice_id: string;
          kg: number | null;
          liters: number | null;
        };
        ComputedFields: never;
        Relationships: [];
      };
      payment_list: {
        Row: {
          allocated_total: number;
          amount: number;
          created_at: string;
          direction: Database['public']['Enums']['payment_direction'];
          id: string;
          invoice_numbers: string | null;
          method: Database['public']['Enums']['payment_method'];
          number: string;
          organization_id: string;
          party_code: string | null;
          party_id: string;
          party_name: string;
          payment_date: string;
          reference: string | null;
          status: Database['public']['Enums']['payment_status'];
          unallocated: number | null;
          void_reason: string | null;
          withheld_amount: number;
        };
        ComputedFields: never;
        Relationships: [
          {
            foreignKeyName: 'payments_organization_id_fkey';
            columns: ['organization_id'];
            isOneToOne: false;
            referencedRelation: 'organizations';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'payments_organization_id_party_id_fkey';
            columns: ['organization_id', 'party_id'];
            isOneToOne: false;
            referencedRelation: 'parties';
            referencedColumns: ['organization_id', 'id'];
          },
        ];
      };
      product_list: {
        Row: {
          archived_at: string | null;
          avg_cost: number | null;
          barcode: string | null;
          base_unit_code: string | null;
          base_unit_id: string;
          brand_id: string | null;
          brand_name: string | null;
          category_id: string | null;
          category_name: string | null;
          created_at: string;
          description: string | null;
          hs_code: string | null;
          hs_code_id: string | null;
          id: string;
          image_path: string | null;
          is_low_stock: boolean | null;
          name: string;
          organization_id: string;
          purchase_rate: number;
          qty_on_hand: number | null;
          reorder_level: number;
          retail_price: number | null;
          sale_rate: number;
          sku: string | null;
          stock_value: number | null;
          tax_category: Database['public']['Enums']['tax_category'];
          track_inventory: boolean;
          updated_at: string;
        };
        ComputedFields: never;
        Relationships: [
          {
            foreignKeyName: 'products_organization_id_base_unit_id_fkey';
            columns: ['organization_id', 'base_unit_id'];
            isOneToOne: false;
            referencedRelation: 'units';
            referencedColumns: ['organization_id', 'id'];
          },
          {
            foreignKeyName: 'products_organization_id_brand_id_fkey';
            columns: ['organization_id', 'brand_id'];
            isOneToOne: false;
            referencedRelation: 'brands';
            referencedColumns: ['organization_id', 'id'];
          },
          {
            foreignKeyName: 'products_organization_id_category_id_fkey';
            columns: ['organization_id', 'category_id'];
            isOneToOne: false;
            referencedRelation: 'categories';
            referencedColumns: ['organization_id', 'id'];
          },
          {
            foreignKeyName: 'products_organization_id_fkey';
            columns: ['organization_id'];
            isOneToOne: false;
            referencedRelation: 'organizations';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'products_organization_id_hs_code_id_fkey';
            columns: ['organization_id', 'hs_code_id'];
            isOneToOne: false;
            referencedRelation: 'hs_codes';
            referencedColumns: ['organization_id', 'id'];
          },
        ];
      };
      production_order_list: {
        Row: {
          completed_at: string | null;
          created_at: string;
          doc_date: string;
          extra_cost: number | null;
          id: string;
          material_cost: number | null;
          materials: string | null;
          notes: string | null;
          number: string | null;
          organization_id: string;
          output_qty: number;
          product_id: string;
          product_name: string;
          qty_base: number;
          recipe_id: string;
          recipe_version: number;
          reversed_at: string | null;
          sku: string | null;
          status: Database['public']['Enums']['production_status'];
          total_cost: number | null;
          unit_code: string | null;
          unit_cost: number | null;
          warehouse_id: string;
          warehouse_name: string;
        };
        ComputedFields: never;
        Relationships: [
          {
            foreignKeyName: 'production_orders_organization_id_fkey';
            columns: ['organization_id'];
            isOneToOne: false;
            referencedRelation: 'organizations';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'production_orders_organization_id_product_id_fkey';
            columns: ['organization_id', 'product_id'];
            isOneToOne: false;
            referencedRelation: 'product_list';
            referencedColumns: ['organization_id', 'id'];
          },
          {
            foreignKeyName: 'production_orders_organization_id_product_id_fkey';
            columns: ['organization_id', 'product_id'];
            isOneToOne: false;
            referencedRelation: 'products';
            referencedColumns: ['organization_id', 'id'];
          },
          {
            foreignKeyName: 'production_orders_organization_id_recipe_id_fkey';
            columns: ['organization_id', 'recipe_id'];
            isOneToOne: false;
            referencedRelation: 'recipe_list';
            referencedColumns: ['organization_id', 'id'];
          },
          {
            foreignKeyName: 'production_orders_organization_id_recipe_id_fkey';
            columns: ['organization_id', 'recipe_id'];
            isOneToOne: false;
            referencedRelation: 'recipes';
            referencedColumns: ['organization_id', 'id'];
          },
          {
            foreignKeyName: 'production_orders_organization_id_warehouse_id_fkey';
            columns: ['organization_id', 'warehouse_id'];
            isOneToOne: false;
            referencedRelation: 'warehouses';
            referencedColumns: ['organization_id', 'id'];
          },
        ];
      };
      recipe_list: {
        Row: {
          base_unit_code: string | null;
          created_at: string;
          id: string;
          is_active: boolean;
          material_count: number | null;
          materials: string | null;
          notes: string | null;
          organization_id: string;
          output_qty: number;
          output_qty_base: number;
          product_id: string;
          product_name: string;
          sku: string | null;
          times_used: number | null;
          unit_code: string | null;
          updated_at: string;
          version: number;
        };
        ComputedFields: never;
        Relationships: [
          {
            foreignKeyName: 'recipes_organization_id_fkey';
            columns: ['organization_id'];
            isOneToOne: false;
            referencedRelation: 'organizations';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'recipes_organization_id_product_id_fkey';
            columns: ['organization_id', 'product_id'];
            isOneToOne: false;
            referencedRelation: 'product_list';
            referencedColumns: ['organization_id', 'id'];
          },
          {
            foreignKeyName: 'recipes_organization_id_product_id_fkey';
            columns: ['organization_id', 'product_id'];
            isOneToOne: false;
            referencedRelation: 'products';
            referencedColumns: ['organization_id', 'id'];
          },
        ];
      };
      stock_movement_list: {
        Row: {
          base_unit_code: string | null;
          created_at: string;
          created_by: string | null;
          created_by_name: string | null;
          id: string;
          movement_date: string;
          movement_type: Database['public']['Enums']['stock_movement_type'];
          organization_id: string;
          product_id: string;
          product_name: string;
          qty: number;
          reason: string | null;
          reference_id: string | null;
          reference_type: string | null;
          sku: string | null;
          transfer_group: string | null;
          unit_cost: number | null;
          value: number | null;
          warehouse_code: string | null;
          warehouse_id: string;
          warehouse_name: string;
        };
        ComputedFields: never;
        Relationships: [
          {
            foreignKeyName: 'stock_movements_organization_id_product_id_fkey';
            columns: ['organization_id', 'product_id'];
            isOneToOne: false;
            referencedRelation: 'product_list';
            referencedColumns: ['organization_id', 'id'];
          },
          {
            foreignKeyName: 'stock_movements_organization_id_product_id_fkey';
            columns: ['organization_id', 'product_id'];
            isOneToOne: false;
            referencedRelation: 'products';
            referencedColumns: ['organization_id', 'id'];
          },
          {
            foreignKeyName: 'stock_movements_organization_id_warehouse_id_fkey';
            columns: ['organization_id', 'warehouse_id'];
            isOneToOne: false;
            referencedRelation: 'warehouses';
            referencedColumns: ['organization_id', 'id'];
          },
        ];
      };
      stock_overview: {
        Row: {
          avg_cost: number | null;
          base_unit_code: string | null;
          category_id: string | null;
          organization_id: string;
          product_archived_at: string | null;
          product_id: string;
          product_name: string;
          qty: number;
          reorder_level: number;
          sku: string | null;
          updated_at: string;
          value: number | null;
          warehouse_code: string | null;
          warehouse_id: string;
          warehouse_name: string;
        };
        ComputedFields: never;
        Relationships: [
          {
            foreignKeyName: 'stock_levels_organization_id_product_id_fkey';
            columns: ['organization_id', 'product_id'];
            isOneToOne: false;
            referencedRelation: 'product_list';
            referencedColumns: ['organization_id', 'id'];
          },
          {
            foreignKeyName: 'stock_levels_organization_id_product_id_fkey';
            columns: ['organization_id', 'product_id'];
            isOneToOne: false;
            referencedRelation: 'products';
            referencedColumns: ['organization_id', 'id'];
          },
          {
            foreignKeyName: 'stock_levels_organization_id_warehouse_id_fkey';
            columns: ['organization_id', 'warehouse_id'];
            isOneToOne: false;
            referencedRelation: 'warehouses';
            referencedColumns: ['organization_id', 'id'];
          },
        ];
      };
      trip_list: {
        Row: {
          cancel_reason: string | null;
          cancelled_at: string | null;
          capacity_kg: number | null;
          capacity_liters: number | null;
          completed_at: string | null;
          created_at: string;
          customers: string | null;
          delivered: number | null;
          dispatched_at: string | null;
          distance_km: number | null;
          driver_name: string | null;
          driver_phone: string | null;
          expenses: number | null;
          failed: number | null;
          id: string;
          invoice_value: number | null;
          kg: number | null;
          liters: number | null;
          notes: string | null;
          number: string;
          odometer_end: number | null;
          odometer_start: number | null;
          organization_id: string;
          registration_no: string | null;
          route: string | null;
          status: Database['public']['Enums']['trip_status'];
          stops: number | null;
          trip_date: string;
          vehicle_id: string;
          vehicle_type: string;
          warehouse_id: string | null;
          warehouse_name: string | null;
        };
        ComputedFields: never;
        Relationships: [
          {
            foreignKeyName: 'trips_organization_id_fkey';
            columns: ['organization_id'];
            isOneToOne: false;
            referencedRelation: 'organizations';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'trips_organization_id_vehicle_id_fkey';
            columns: ['organization_id', 'vehicle_id'];
            isOneToOne: false;
            referencedRelation: 'vehicle_list';
            referencedColumns: ['organization_id', 'id'];
          },
          {
            foreignKeyName: 'trips_organization_id_vehicle_id_fkey';
            columns: ['organization_id', 'vehicle_id'];
            isOneToOne: false;
            referencedRelation: 'vehicles';
            referencedColumns: ['organization_id', 'id'];
          },
          {
            foreignKeyName: 'trips_organization_id_warehouse_id_fkey';
            columns: ['organization_id', 'warehouse_id'];
            isOneToOne: false;
            referencedRelation: 'warehouses';
            referencedColumns: ['organization_id', 'id'];
          },
        ];
      };
      trip_stop_list: {
        Row: {
          delivered_at: string | null;
          delivery_status: Database['public']['Enums']['delivery_status'];
          doc_date: string;
          grand_total: number;
          id: string;
          invoice_id: string;
          invoice_number: string | null;
          is_active: boolean;
          kg: number | null;
          liters: number | null;
          note: string | null;
          organization_id: string;
          party_address: string | null;
          party_name: string | null;
          party_phone: string | null;
          received_by: string | null;
          stop_no: number;
          trip_id: string;
        };
        ComputedFields: never;
        Relationships: [
          {
            foreignKeyName: 'trip_stops_organization_id_invoice_id_fkey';
            columns: ['organization_id', 'invoice_id'];
            isOneToOne: false;
            referencedRelation: 'deliverable_invoice_list';
            referencedColumns: ['organization_id', 'id'];
          },
          {
            foreignKeyName: 'trip_stops_organization_id_invoice_id_fkey';
            columns: ['organization_id', 'invoice_id'];
            isOneToOne: false;
            referencedRelation: 'invoice_list';
            referencedColumns: ['organization_id', 'id'];
          },
          {
            foreignKeyName: 'trip_stops_organization_id_invoice_id_fkey';
            columns: ['organization_id', 'invoice_id'];
            isOneToOne: false;
            referencedRelation: 'invoices';
            referencedColumns: ['organization_id', 'id'];
          },
          {
            foreignKeyName: 'trip_stops_organization_id_trip_id_fkey';
            columns: ['organization_id', 'trip_id'];
            isOneToOne: false;
            referencedRelation: 'trip_list';
            referencedColumns: ['organization_id', 'id'];
          },
          {
            foreignKeyName: 'trip_stops_organization_id_trip_id_fkey';
            columns: ['organization_id', 'trip_id'];
            isOneToOne: false;
            referencedRelation: 'trips';
            referencedColumns: ['organization_id', 'id'];
          },
        ];
      };
      vehicle_list: {
        Row: {
          archived_at: string | null;
          capacity_kg: number | null;
          capacity_liters: number | null;
          compartments: number | null;
          created_at: string;
          created_by: string | null;
          driver_name: string | null;
          driver_phone: string | null;
          id: string;
          last_trip_date: string | null;
          name: string | null;
          notes: string | null;
          organization_id: string;
          owner_name: string | null;
          ownership: string;
          registration_no: string;
          trips_completed: number | null;
          trips_open: number | null;
          updated_at: string;
          updated_by: string | null;
          vehicle_type: string;
        };
        ComputedFields: never;
        Insert: {
          archived_at?: string | null;
          capacity_kg?: number | null;
          capacity_liters?: number | null;
          compartments?: number | null;
          created_at?: string | null;
          created_by?: string | null;
          driver_name?: string | null;
          driver_phone?: string | null;
          id?: string | null;
          last_trip_date?: never;
          name?: string | null;
          notes?: string | null;
          organization_id?: string | null;
          owner_name?: string | null;
          ownership?: string | null;
          registration_no?: string | null;
          trips_completed?: never;
          trips_open?: never;
          updated_at?: string | null;
          updated_by?: string | null;
          vehicle_type?: string | null;
        };
        Update: {
          archived_at?: string | null;
          capacity_kg?: number | null;
          capacity_liters?: number | null;
          compartments?: number | null;
          created_at?: string | null;
          created_by?: string | null;
          driver_name?: string | null;
          driver_phone?: string | null;
          id?: string | null;
          last_trip_date?: never;
          name?: string | null;
          notes?: string | null;
          organization_id?: string | null;
          owner_name?: string | null;
          ownership?: string | null;
          registration_no?: string | null;
          trips_completed?: never;
          trips_open?: never;
          updated_at?: string | null;
          updated_by?: string | null;
          vehicle_type?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'vehicles_organization_id_fkey';
            columns: ['organization_id'];
            isOneToOne: false;
            referencedRelation: 'organizations';
            referencedColumns: ['id'];
          },
        ];
      };
    };
    Functions: {
      accept_invitation: {
        Args: { p_token: string };
        Returns: {
          address: NonNullable<Json>;
          allow_negative_stock: boolean;
          created_at: string;
          created_by: string | null;
          currency_code: string;
          deleted_at: string | null;
          fiscal_year_start_month: number;
          id: string;
          invoice_prefix: string;
          legal_name: string | null;
          locale: string;
          logo_path: string | null;
          name: string;
          ntn: string | null;
          onboarding_completed: boolean;
          plan_id: string;
          settings: NonNullable<Json>;
          slug: string;
          status: Database['public']['Enums']['org_status'];
          strn: string | null;
          timezone: string;
          updated_at: string;
          updated_by: string | null;
        };
        SetofOptions: {
          from: '*';
          to: 'organizations';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      adjust_stock: {
        Args: {
          p_date?: string;
          p_org_id: string;
          p_product_id: string;
          p_qty: number;
          p_reason: string;
          p_unit_cost?: number;
          p_unit_id: string;
          p_warehouse_id: string;
        };
        Returns: {
          created_at: string;
          created_by: string | null;
          id: string;
          movement_date: string;
          movement_type: Database['public']['Enums']['stock_movement_type'];
          organization_id: string;
          product_id: string;
          qty: number;
          reason: string | null;
          reference_id: string | null;
          reference_type: string | null;
          transfer_group: string | null;
          unit_cost: number | null;
          warehouse_id: string;
        };
        SetofOptions: {
          from: '*';
          to: 'stock_movements';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      admin_assert: { Args: Record<PropertyKey, never>; Returns: undefined };
      admin_create_organization: {
        Args: { p_name: string; p_owner_email: string; p_plan_id?: string; p_slug: string };
        Returns: {
          address: NonNullable<Json>;
          allow_negative_stock: boolean;
          created_at: string;
          created_by: string | null;
          currency_code: string;
          deleted_at: string | null;
          fiscal_year_start_month: number;
          id: string;
          invoice_prefix: string;
          legal_name: string | null;
          locale: string;
          logo_path: string | null;
          name: string;
          ntn: string | null;
          onboarding_completed: boolean;
          plan_id: string;
          settings: NonNullable<Json>;
          slug: string;
          status: Database['public']['Enums']['org_status'];
          strn: string | null;
          timezone: string;
          updated_at: string;
          updated_by: string | null;
        };
        SetofOptions: {
          from: '*';
          to: 'organizations';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      admin_list_plans: {
        Args: Record<PropertyKey, never>;
        Returns: {
          code: string;
          created_at: string;
          created_by: string | null;
          id: string;
          is_default: boolean;
          max_invoices_per_month: number;
          max_products: number;
          max_storage_mb: number;
          max_users: number;
          name: string;
          updated_at: string;
          updated_by: string | null;
        }[];
        SetofOptions: {
          from: '*';
          to: 'plans';
          isOneToOne: false;
          isSetofReturn: true;
        };
      };
      admin_save_plan: {
        Args: {
          p_code: string;
          p_id?: string;
          p_is_default?: boolean;
          p_max_invoices_per_month: number;
          p_max_products: number;
          p_max_storage_mb: number;
          p_max_users: number;
          p_name: string;
        };
        Returns: {
          code: string;
          created_at: string;
          created_by: string | null;
          id: string;
          is_default: boolean;
          max_invoices_per_month: number;
          max_products: number;
          max_storage_mb: number;
          max_users: number;
          name: string;
          updated_at: string;
          updated_by: string | null;
        };
        SetofOptions: {
          from: '*';
          to: 'plans';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      admin_set_org_plan: {
        Args: { p_org_id: string; p_plan_id: string };
        Returns: {
          address: NonNullable<Json>;
          allow_negative_stock: boolean;
          created_at: string;
          created_by: string | null;
          currency_code: string;
          deleted_at: string | null;
          fiscal_year_start_month: number;
          id: string;
          invoice_prefix: string;
          legal_name: string | null;
          locale: string;
          logo_path: string | null;
          name: string;
          ntn: string | null;
          onboarding_completed: boolean;
          plan_id: string;
          settings: NonNullable<Json>;
          slug: string;
          status: Database['public']['Enums']['org_status'];
          strn: string | null;
          timezone: string;
          updated_at: string;
          updated_by: string | null;
        };
        SetofOptions: {
          from: '*';
          to: 'organizations';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      admin_set_org_status: {
        Args: { p_org_id: string; p_status: Database['public']['Enums']['org_status'] };
        Returns: {
          address: NonNullable<Json>;
          allow_negative_stock: boolean;
          created_at: string;
          created_by: string | null;
          currency_code: string;
          deleted_at: string | null;
          fiscal_year_start_month: number;
          id: string;
          invoice_prefix: string;
          legal_name: string | null;
          locale: string;
          logo_path: string | null;
          name: string;
          ntn: string | null;
          onboarding_completed: boolean;
          plan_id: string;
          settings: NonNullable<Json>;
          slug: string;
          status: Database['public']['Enums']['org_status'];
          strn: string | null;
          timezone: string;
          updated_at: string;
          updated_by: string | null;
        };
        SetofOptions: {
          from: '*';
          to: 'organizations';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      admin_tenants: {
        Args: Record<PropertyKey, never>;
        Returns: {
          created_at: string;
          id: string;
          invoices_this_month: number;
          last_activity: string;
          max_invoices_per_month: number;
          max_products: number;
          max_storage_mb: number;
          max_users: number;
          members: number;
          name: string;
          owner_email: string;
          plan_code: string;
          plan_id: string;
          plan_name: string;
          products: number;
          slug: string;
          status: Database['public']['Enums']['org_status'];
          storage_mb: number;
        }[];
      };
      allocate_payment: {
        Args: { p_allocations: Json; p_payment_id: string };
        Returns: {
          allocated_total: number;
          amount: number;
          bank_account: string | null;
          created_at: string;
          created_by: string | null;
          direction: Database['public']['Enums']['payment_direction'];
          fiscal_year: number;
          id: string;
          method: Database['public']['Enums']['payment_method'];
          notes: string | null;
          number: string;
          organization_id: string;
          party_id: string;
          payment_date: string;
          reference: string | null;
          status: Database['public']['Enums']['payment_status'];
          unallocated: number | null;
          updated_at: string;
          updated_by: string | null;
          void_reason: string | null;
          voided_at: string | null;
          voided_by: string | null;
          withheld_amount: number;
        };
        SetofOptions: {
          from: '*';
          to: 'payments';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      apply_payment_allocations: {
        Args: {
          p_allocations: Json;
          p_payment: Omit<
            Database['public']['Tables']['payments']['Row'],
            Database['public']['Tables']['payments']['ComputedFields']
          >;
        };
        Returns: number;
      };
      assert_invoice_role: {
        Args: { p_kind: Database['public']['Enums']['invoice_kind']; p_org_id: string };
        Returns: undefined;
      };
      assert_period_open: { Args: { p_date: string; p_org_id: string }; Returns: undefined };
      assert_stock_product: {
        Args: { p_org_id: string; p_product_id: string; p_what: string };
        Returns: {
          archived_at: string | null;
          barcode: string | null;
          base_unit_id: string;
          brand_id: string | null;
          category_id: string | null;
          created_at: string;
          created_by: string | null;
          description: string | null;
          hs_code_id: string | null;
          id: string;
          image_path: string | null;
          name: string;
          organization_id: string;
          purchase_rate: number;
          reorder_level: number;
          retail_price: number | null;
          sale_rate: number;
          sku: string;
          tax_category: Database['public']['Enums']['tax_category'];
          track_inventory: boolean;
          updated_at: string;
          updated_by: string | null;
        };
        SetofOptions: {
          from: '*';
          to: 'products';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      assert_stock_role: { Args: { p_org_id: string }; Returns: undefined };
      assert_trip_role: { Args: { p_org_id: string }; Returns: undefined };
      attach_tenant_triggers: {
        Args: { p_redact?: string[]; p_table: unknown };
        Returns: undefined;
      };
      can_create_organization: { Args: Record<PropertyKey, never>; Returns: boolean };
      cancel_invoice: {
        Args: { p_invoice_id: string; p_reason: string };
        Returns: {
          amount_paid: number;
          balance: number | null;
          buyer_status: Database['public']['Enums']['party_tax_status'] | null;
          cancel_reason: string | null;
          cancelled_at: string | null;
          cancelled_by: string | null;
          converted_from_id: string | null;
          created_at: string;
          created_by: string | null;
          credited_total: number;
          doc_date: string;
          due_date: string | null;
          fbr_environment: string | null;
          fbr_invoice_number: string | null;
          fbr_submitted_at: string | null;
          fiscal_year: number | null;
          grand_total: number;
          id: string;
          kind: Database['public']['Enums']['invoice_kind'];
          notes: string | null;
          number: string | null;
          organization_id: string;
          original_invoice_id: string | null;
          party_id: string;
          party_snapshot: Json | null;
          posted_at: string | null;
          posted_by: string | null;
          price_includes_tax: boolean;
          status: Database['public']['Enums']['invoice_status'];
          supplier_reference: string | null;
          tax_total: number;
          terms: string | null;
          updated_at: string;
          updated_by: string | null;
          value_total: number;
          warehouse_id: string | null;
          withheld_total: number;
        };
        SetofOptions: {
          from: '*';
          to: 'invoices';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      cancel_trip: {
        Args: { p_reason: string; p_trip_id: string };
        Returns: {
          cancel_reason: string | null;
          cancelled_at: string | null;
          cancelled_by: string | null;
          completed_at: string | null;
          completed_by: string | null;
          created_at: string;
          created_by: string | null;
          dispatched_at: string | null;
          dispatched_by: string | null;
          driver_name: string | null;
          driver_phone: string | null;
          id: string;
          notes: string | null;
          number: string;
          odometer_end: number | null;
          odometer_start: number | null;
          organization_id: string;
          route: string | null;
          status: Database['public']['Enums']['trip_status'];
          trip_date: string;
          updated_at: string;
          updated_by: string | null;
          vehicle_id: string;
          warehouse_id: string | null;
        };
        SetofOptions: {
          from: '*';
          to: 'trips';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      change_member_role: {
        Args: { p_member_id: string; p_role: Database['public']['Enums']['org_role'] };
        Returns: {
          created_at: string;
          created_by: string | null;
          id: string;
          organization_id: string;
          role: Database['public']['Enums']['org_role'];
          status: Database['public']['Enums']['member_status'];
          updated_at: string;
          updated_by: string | null;
          user_id: string;
        };
        SetofOptions: {
          from: '*';
          to: 'organization_members';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      change_tax_rate: {
        Args: {
          p_amount_per_unit?: number;
          p_from: string;
          p_is_exempt?: boolean;
          p_notes?: string;
          p_rate?: number;
          p_rule_id: string;
        };
        Returns: {
          amount_per_unit: number | null;
          buyer_status: Database['public']['Enums']['party_tax_status'] | null;
          created_at: string;
          created_by: string | null;
          effective_from: string;
          effective_to: string | null;
          hs_code_id: string | null;
          id: string;
          is_exempt: boolean;
          notes: string | null;
          organization_id: string;
          product_id: string | null;
          rate: number | null;
          tax_category: Database['public']['Enums']['tax_category'] | null;
          tax_type_id: string;
          unit_id: string | null;
          updated_at: string;
          updated_by: string | null;
        };
        SetofOptions: {
          from: '*';
          to: 'tax_rules';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      close_period: {
        Args: { p_month: string; p_notes?: string; p_org_id: string };
        Returns: {
          closed_at: string | null;
          closed_by: string | null;
          created_at: string;
          created_by: string | null;
          id: string;
          notes: string | null;
          organization_id: string;
          period_month: string;
          reopen_reason: string | null;
          reopened_at: string | null;
          reopened_by: string | null;
          snapshot: Json | null;
          status: Database['public']['Enums']['period_status'];
          updated_at: string;
          updated_by: string | null;
        };
        SetofOptions: {
          from: '*';
          to: 'accounting_periods';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      complete_production: {
        Args: { p_order_id: string };
        Returns: {
          completed_at: string | null;
          completed_by: string | null;
          created_at: string;
          created_by: string | null;
          doc_date: string;
          extra_cost: number;
          id: string;
          material_cost: number | null;
          notes: string | null;
          number: string | null;
          organization_id: string;
          output_qty: number;
          output_unit_id: string;
          product_id: string;
          qty_base: number;
          recipe_id: string;
          reverse_date: string | null;
          reverse_reason: string | null;
          reversed_at: string | null;
          reversed_by: string | null;
          status: Database['public']['Enums']['production_status'];
          total_cost: number | null;
          unit_cost: number | null;
          unit_factor: number;
          updated_at: string;
          updated_by: string | null;
          warehouse_id: string;
        };
        SetofOptions: {
          from: '*';
          to: 'production_orders';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      complete_trip: {
        Args: { p_odometer_end?: number; p_trip_id: string };
        Returns: {
          cancel_reason: string | null;
          cancelled_at: string | null;
          cancelled_by: string | null;
          completed_at: string | null;
          completed_by: string | null;
          created_at: string;
          created_by: string | null;
          dispatched_at: string | null;
          dispatched_by: string | null;
          driver_name: string | null;
          driver_phone: string | null;
          id: string;
          notes: string | null;
          number: string;
          odometer_end: number | null;
          odometer_start: number | null;
          organization_id: string;
          route: string | null;
          status: Database['public']['Enums']['trip_status'];
          trip_date: string;
          updated_at: string;
          updated_by: string | null;
          vehicle_id: string;
          warehouse_id: string | null;
        };
        SetofOptions: {
          from: '*';
          to: 'trips';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      compute_tax_line: { Args: { p_input: Json }; Returns: Json };
      convert_quotation: {
        Args: { p_quotation_id: string };
        Returns: {
          amount_paid: number;
          balance: number | null;
          buyer_status: Database['public']['Enums']['party_tax_status'] | null;
          cancel_reason: string | null;
          cancelled_at: string | null;
          cancelled_by: string | null;
          converted_from_id: string | null;
          created_at: string;
          created_by: string | null;
          credited_total: number;
          doc_date: string;
          due_date: string | null;
          fbr_environment: string | null;
          fbr_invoice_number: string | null;
          fbr_submitted_at: string | null;
          fiscal_year: number | null;
          grand_total: number;
          id: string;
          kind: Database['public']['Enums']['invoice_kind'];
          notes: string | null;
          number: string | null;
          organization_id: string;
          original_invoice_id: string | null;
          party_id: string;
          party_snapshot: Json | null;
          posted_at: string | null;
          posted_by: string | null;
          price_includes_tax: boolean;
          status: Database['public']['Enums']['invoice_status'];
          supplier_reference: string | null;
          tax_total: number;
          terms: string | null;
          updated_at: string;
          updated_by: string | null;
          value_total: number;
          warehouse_id: string | null;
          withheld_total: number;
        };
        SetofOptions: {
          from: '*';
          to: 'invoices';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      create_invitation: {
        Args: {
          p_email: string;
          p_org_id: string;
          p_role: Database['public']['Enums']['org_role'];
        };
        Returns: {
          expires_at: string;
          invitation_id: string;
          token: string;
        }[];
      };
      create_organization: {
        Args: {
          p_address?: Json;
          p_currency_code?: string;
          p_default_further_tax_rate?: number;
          p_default_sales_tax_rate?: number;
          p_fiscal_year_start_month?: number;
          p_invoice_prefix?: string;
          p_legal_name?: string;
          p_locale?: string;
          p_name: string;
          p_ntn?: string;
          p_slug: string;
          p_strn?: string;
          p_timezone?: string;
        };
        Returns: {
          address: NonNullable<Json>;
          allow_negative_stock: boolean;
          created_at: string;
          created_by: string | null;
          currency_code: string;
          deleted_at: string | null;
          fiscal_year_start_month: number;
          id: string;
          invoice_prefix: string;
          legal_name: string | null;
          locale: string;
          logo_path: string | null;
          name: string;
          ntn: string | null;
          onboarding_completed: boolean;
          plan_id: string;
          settings: NonNullable<Json>;
          slug: string;
          status: Database['public']['Enums']['org_status'];
          strn: string | null;
          timezone: string;
          updated_at: string;
          updated_by: string | null;
        };
        SetofOptions: {
          from: '*';
          to: 'organizations';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      create_return_note: {
        Args: { p_invoice_id: string; p_lines?: Json; p_reason?: string };
        Returns: {
          amount_paid: number;
          balance: number | null;
          buyer_status: Database['public']['Enums']['party_tax_status'] | null;
          cancel_reason: string | null;
          cancelled_at: string | null;
          cancelled_by: string | null;
          converted_from_id: string | null;
          created_at: string;
          created_by: string | null;
          credited_total: number;
          doc_date: string;
          due_date: string | null;
          fbr_environment: string | null;
          fbr_invoice_number: string | null;
          fbr_submitted_at: string | null;
          fiscal_year: number | null;
          grand_total: number;
          id: string;
          kind: Database['public']['Enums']['invoice_kind'];
          notes: string | null;
          number: string | null;
          organization_id: string;
          original_invoice_id: string | null;
          party_id: string;
          party_snapshot: Json | null;
          posted_at: string | null;
          posted_by: string | null;
          price_includes_tax: boolean;
          status: Database['public']['Enums']['invoice_status'];
          supplier_reference: string | null;
          tax_total: number;
          terms: string | null;
          updated_at: string;
          updated_by: string | null;
          value_total: number;
          warehouse_id: string | null;
          withheld_total: number;
        };
        SetofOptions: {
          from: '*';
          to: 'invoices';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      current_org_role: {
        Args: { p_org_id: string };
        Returns: Database['public']['Enums']['org_role'];
      };
      dashboard_summary: {
        Args: { p_from: string; p_org_id: string; p_to: string };
        Returns: Json;
      };
      dashboard_trend: {
        Args: { p_months?: number; p_org_id: string };
        Returns: {
          month: string;
          purchases: number;
          received: number;
          sales: number;
        }[];
      };
      delete_invoice_draft: { Args: { p_invoice_id: string }; Returns: undefined };
      delete_production_draft: { Args: { p_order_id: string }; Returns: undefined };
      delete_record: {
        Args: { p_id: string; p_kind: string; p_org_id: string };
        Returns: undefined;
      };
      delete_stock_movements: { Args: { p_ids: string[] }; Returns: undefined };
      dispatch_trip: {
        Args: { p_odometer_start?: number; p_trip_id: string };
        Returns: {
          cancel_reason: string | null;
          cancelled_at: string | null;
          cancelled_by: string | null;
          completed_at: string | null;
          completed_by: string | null;
          created_at: string;
          created_by: string | null;
          dispatched_at: string | null;
          dispatched_by: string | null;
          driver_name: string | null;
          driver_phone: string | null;
          id: string;
          notes: string | null;
          number: string;
          odometer_end: number | null;
          odometer_start: number | null;
          organization_id: string;
          route: string | null;
          status: Database['public']['Enums']['trip_status'];
          trip_date: string;
          updated_at: string;
          updated_by: string | null;
          vehicle_id: string;
          warehouse_id: string | null;
        };
        SetofOptions: {
          from: '*';
          to: 'trips';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      einvoice_token_status: {
        Args: { p_org_id: string };
        Returns: {
          environment: string;
          token_hint: string;
          updated_at: string;
        }[];
      };
      fiscal_year_of: { Args: { p_date: string; p_start_month: number }; Returns: number };
      get_invitation_preview: {
        Args: { p_token: string };
        Returns: {
          email: string;
          is_valid: boolean;
          organization_name: string;
          role: Database['public']['Enums']['org_role'];
        }[];
      };
      grant_select_except: { Args: { p_hidden: string[]; p_table: string }; Returns: undefined };
      has_org_role: {
        Args: { p_org_id: string; p_roles: Database['public']['Enums']['org_role'][] };
        Returns: boolean;
      };
      import_products: {
        Args: { p_org_id: string; p_rows: Json; p_warehouse_id?: string };
        Returns: {
          created: number;
          opening_movements: number;
          updated: number;
        }[];
      };
      invoice_doc_type: {
        Args: { p_kind: Database['public']['Enums']['invoice_kind'] };
        Returns: string;
      };
      invoice_line_tax_specs: {
        Args: {
          p_date: string;
          p_kind: Database['public']['Enums']['invoice_kind'];
          p_org_id: string;
          p_party_id: string;
          p_product_id: string;
        };
        Returns: Json;
      };
      invoice_roles: {
        Args: { p_kind: Database['public']['Enums']['invoice_kind'] };
        Returns: Database['public']['Enums']['org_role'][];
      };
      invoice_tax_context: {
        Args: {
          p_inv: Omit<
            Database['public']['Tables']['invoices']['Row'],
            Database['public']['Tables']['invoices']['ComputedFields']
          >;
        };
        Returns: Record<string, unknown>;
      };
      invoice_tax_side: {
        Args: { p_kind: Database['public']['Enums']['invoice_kind'] };
        Returns: string;
      };
      is_org_member: {
        Args: { p_min_role?: Database['public']['Enums']['org_role']; p_org_id: string };
        Returns: boolean;
      };
      is_period_closed: { Args: { p_date: string; p_org_id: string }; Returns: boolean };
      is_platform_admin: { Args: Record<PropertyKey, never>; Returns: boolean };
      member_org_ids: {
        Args: { p_min_role?: Database['public']['Enums']['org_role'] };
        Returns: string[];
      };
      my_organizations: {
        Args: Record<PropertyKey, never>;
        Returns: {
          currency_code: string;
          id: string;
          locale: string;
          logo_path: string;
          member_status: Database['public']['Enums']['member_status'];
          name: string;
          org_status: Database['public']['Enums']['org_status'];
          role: Database['public']['Enums']['org_role'];
          slug: string;
          timezone: string;
        }[];
      };
      next_document_number: {
        Args: { p_doc_date: string; p_doc_type: string; p_org_id: string };
        Returns: string;
      };
      org_activity: {
        Args: {
          p_action?: Database['public']['Enums']['audit_action'];
          p_actor?: string;
          p_from?: string;
          p_limit?: number;
          p_offset?: number;
          p_org_id: string;
          p_search?: string;
          p_table?: string;
          p_to?: string;
        };
        Returns: {
          action: Database['public']['Enums']['audit_action'];
          actor_email: string;
          actor_id: string;
          actor_name: string;
          after: Json;
          at: string;
          before: Json;
          changed_columns: string[];
          id: number;
          label: string;
          row_id: string;
          table_name: string;
          total: number;
        }[];
      };
      org_member_directory: {
        Args: { p_org_id: string };
        Returns: {
          avatar_path: string;
          email: string;
          full_name: string;
          joined_at: string;
          member_id: string;
          role: Database['public']['Enums']['org_role'];
          status: Database['public']['Enums']['member_status'];
          user_id: string;
        }[];
      };
      org_role_rank: { Args: { p_role: Database['public']['Enums']['org_role'] }; Returns: number };
      org_today: { Args: { p_org_id: string }; Returns: string };
      owner_delete_invoice: { Args: { p_id: string }; Returns: undefined };
      party_aging: {
        Args: {
          p_as_of?: string;
          p_direction?: Database['public']['Enums']['payment_direction'];
          p_org_id: string;
        };
        Returns: {
          d1_30: number;
          d31_60: number;
          d61_90: number;
          d90_plus: number;
          not_due: number;
          oldest_due: string;
          on_account: number;
          party_code: string;
          party_id: string;
          party_name: string;
          total: number;
        }[];
      };
      party_outstanding: { Args: { p_party_id: string }; Returns: number };
      party_statement: {
        Args: { p_from?: string; p_party_id: string; p_to?: string };
        Returns: {
          balance: number;
          credit: number;
          debit: number;
          description: string;
          doc_id: string;
          entry_date: string;
          entry_type: string;
          line_no: number;
          number: string;
        }[];
      };
      payment_doc_type: {
        Args: { p_direction: Database['public']['Enums']['payment_direction'] };
        Returns: string;
      };
      period_figures: { Args: { p_month: string; p_org_id: string }; Returns: Json };
      period_overview: {
        Args: { p_months?: number; p_org_id: string };
        Returns: {
          can_close: boolean;
          closed_at: string;
          closed_by_name: string;
          figures: Json;
          notes: string;
          period_month: string;
          reopen_reason: string;
          reopened_at: string;
          reopened_by_name: string;
          snapshot: Json;
          status: string;
        }[];
      };
      post_invoice: {
        Args: { p_invoice_id: string };
        Returns: {
          amount_paid: number;
          balance: number | null;
          buyer_status: Database['public']['Enums']['party_tax_status'] | null;
          cancel_reason: string | null;
          cancelled_at: string | null;
          cancelled_by: string | null;
          converted_from_id: string | null;
          created_at: string;
          created_by: string | null;
          credited_total: number;
          doc_date: string;
          due_date: string | null;
          fbr_environment: string | null;
          fbr_invoice_number: string | null;
          fbr_submitted_at: string | null;
          fiscal_year: number | null;
          grand_total: number;
          id: string;
          kind: Database['public']['Enums']['invoice_kind'];
          notes: string | null;
          number: string | null;
          organization_id: string;
          original_invoice_id: string | null;
          party_id: string;
          party_snapshot: Json | null;
          posted_at: string | null;
          posted_by: string | null;
          price_includes_tax: boolean;
          status: Database['public']['Enums']['invoice_status'];
          supplier_reference: string | null;
          tax_total: number;
          terms: string | null;
          updated_at: string;
          updated_by: string | null;
          value_total: number;
          warehouse_id: string | null;
          withheld_total: number;
        };
        SetofOptions: {
          from: '*';
          to: 'invoices';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      preview_line_tax: {
        Args: {
          p_buyer_status?: Database['public']['Enums']['party_tax_status'];
          p_date?: string;
          p_discount?: number;
          p_doc_kind?: string;
          p_inclusive?: boolean;
          p_org_id: string;
          p_product_id: string;
          p_qty: number;
          p_rate: number;
          p_unit_id: string;
        };
        Returns: Json;
      };
      product_unit_factor: { Args: { p_product_id: string; p_unit_id: string }; Returns: number };
      product_where_used: {
        Args: { p_product_id: string };
        Returns: {
          consumed_base: number;
          is_active: boolean;
          output_qty: number;
          output_unit_code: string;
          product_id: string;
          product_name: string;
          qty: number;
          recipe_id: string;
          sku: string;
          unit_code: string;
          version: number;
        }[];
      };
      production_costs_visible: {
        Args: Record<PropertyKey, never>;
        Returns: {
          extra_cost: number;
          material_cost: number;
          order_id: string;
          total_cost: number;
          unit_cost: number;
        }[];
      };
      production_line_costs_visible: {
        Args: { p_order_id: string };
        Returns: {
          cost: number;
          line_id: string;
          unit_cost: number;
        }[];
      };
      rebuild_product_stock: { Args: { p_product_id: string }; Returns: undefined };
      recipe_scaled_qty: {
        Args: {
          p_line_qty: number;
          p_order_output_base: number;
          p_recipe_output_base: number;
          p_wastage_pct: number;
        };
        Returns: number;
      };
      record_delivery: {
        Args: {
          p_invoice_id: string;
          p_note?: string;
          p_received_by?: string;
          p_status: Database['public']['Enums']['delivery_status'];
          p_trip_id: string;
        };
        Returns: {
          created_at: string;
          created_by: string | null;
          delivered_at: string | null;
          delivery_status: Database['public']['Enums']['delivery_status'];
          id: string;
          invoice_id: string;
          is_active: boolean;
          note: string | null;
          organization_id: string;
          received_by: string | null;
          stop_no: number;
          trip_id: string;
          updated_at: string;
          updated_by: string | null;
        };
        SetofOptions: {
          from: '*';
          to: 'trip_stops';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      record_einvoice_result: {
        Args: {
          p_action: string;
          p_duration_ms: number;
          p_environment: string;
          p_errors: string[];
          p_fbr_invoice_number: string;
          p_http_status: number;
          p_invoice_id: string;
          p_request: Json;
          p_response: Json;
          p_scenario_id: string;
          p_status: string;
          p_user_id: string;
        };
        Returns: {
          action: string;
          created_at: string;
          created_by: string | null;
          duration_ms: number | null;
          environment: string;
          errors: string[];
          fbr_invoice_number: string | null;
          http_status: number | null;
          id: string;
          invoice_id: string;
          organization_id: string;
          request: NonNullable<Json>;
          response: Json | null;
          scenario_id: string | null;
          status: string;
        };
        SetofOptions: {
          from: '*';
          to: 'einvoice_submissions';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      record_invoice_email: {
        Args: {
          p_cc: string[];
          p_error: string;
          p_invoice_id: string;
          p_provider_id: string;
          p_status: string;
          p_subject: string;
          p_to: string[];
        };
        Returns: {
          cc_addresses: string[];
          created_at: string;
          created_by: string | null;
          error: string | null;
          id: string;
          invoice_id: string;
          organization_id: string;
          provider_id: string | null;
          status: string;
          subject: string;
          to_addresses: string[];
        };
        SetofOptions: {
          from: '*';
          to: 'invoice_emails';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      record_opening_stock: {
        Args: {
          p_date?: string;
          p_org_id: string;
          p_product_id: string;
          p_qty: number;
          p_unit_cost: number;
          p_unit_id: string;
          p_warehouse_id: string;
        };
        Returns: {
          created_at: string;
          created_by: string | null;
          id: string;
          movement_date: string;
          movement_type: Database['public']['Enums']['stock_movement_type'];
          organization_id: string;
          product_id: string;
          qty: number;
          reason: string | null;
          reference_id: string | null;
          reference_type: string | null;
          transfer_group: string | null;
          unit_cost: number | null;
          warehouse_id: string;
        };
        SetofOptions: {
          from: '*';
          to: 'stock_movements';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      record_payment: {
        Args: { p: Json };
        Returns: {
          allocated_total: number;
          amount: number;
          bank_account: string | null;
          created_at: string;
          created_by: string | null;
          direction: Database['public']['Enums']['payment_direction'];
          fiscal_year: number;
          id: string;
          method: Database['public']['Enums']['payment_method'];
          notes: string | null;
          number: string;
          organization_id: string;
          party_id: string;
          payment_date: string;
          reference: string | null;
          status: Database['public']['Enums']['payment_status'];
          unallocated: number | null;
          updated_at: string;
          updated_by: string | null;
          void_reason: string | null;
          voided_at: string | null;
          voided_by: string | null;
          withheld_amount: number;
        };
        SetofOptions: {
          from: '*';
          to: 'payments';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      refresh_invoice_totals: { Args: { p_invoice_id: string }; Returns: undefined };
      remove_member: { Args: { p_member_id: string }; Returns: undefined };
      reopen_period: {
        Args: { p_month: string; p_org_id: string; p_reason: string };
        Returns: {
          closed_at: string | null;
          closed_by: string | null;
          created_at: string;
          created_by: string | null;
          id: string;
          notes: string | null;
          organization_id: string;
          period_month: string;
          reopen_reason: string | null;
          reopened_at: string | null;
          reopened_by: string | null;
          snapshot: Json | null;
          status: Database['public']['Enums']['period_status'];
          updated_at: string;
          updated_by: string | null;
        };
        SetofOptions: {
          from: '*';
          to: 'accounting_periods';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      report_assert_member: { Args: { p_org_id: string }; Returns: undefined };
      report_can_view_cost: { Args: { p_org_id: string }; Returns: boolean };
      report_deliveries: {
        Args: { p_from: string; p_org_id: string; p_to: string };
        Returns: {
          distance_km: number;
          expense_per_liter: number;
          expenses: number;
          failed: number;
          invoice_value: number;
          invoices: number;
          kg: number;
          liters: number;
          per_unit_levy: number;
          registration_no: string;
          trips: number;
          vehicle_id: string;
          vehicle_type: string;
        }[];
      };
      report_materials_consumed: {
        Args: { p_from: string; p_org_id: string; p_to: string };
        Returns: {
          cost: number;
          name: string;
          orders: number;
          product_id: string;
          qty: number;
          sku: string;
          unit: string;
          used_in: string;
        }[];
      };
      report_production: {
        Args: { p_from: string; p_org_id: string; p_to: string };
        Returns: {
          avg_unit_cost: number;
          extra_cost: number;
          material_cost: number;
          name: string;
          orders: number;
          product_id: string;
          qty: number;
          sku: string;
          total_cost: number;
          unit: string;
        }[];
      };
      report_sales_tax_detail: {
        Args: { p_from: string; p_org_id: string; p_side: string; p_to: string };
        Returns: {
          doc_date: string;
          fbr_invoice_number: string;
          further_tax: number;
          hs_code: string;
          kind: string;
          number: string;
          other_tax: number;
          party_cnic: string;
          party_name: string;
          party_ntn: string;
          product_name: string;
          qty: number;
          registered: boolean;
          sales_tax: number;
          st_rate: number;
          total: number;
          unit: string;
          value: number;
          withheld: number;
        }[];
      };
      report_sales_tax_summary: {
        Args: { p_from: string; p_org_id: string; p_to: string };
        Returns: {
          amount_per_unit: number;
          code: string;
          doc_count: number;
          name: string;
          rate: number;
          side: string;
          tax: number;
          taxable_value: number;
          treatment: string;
        }[];
      };
      report_slow_moving: {
        Args: { p_days?: number; p_org_id: string };
        Returns: {
          days_since: number;
          last_sale: string;
          name: string;
          product_id: string;
          qty: number;
          sku: string;
          unit: string;
          value: number;
        }[];
      };
      report_stock_movement: {
        Args: { p_from: string; p_org_id: string; p_to: string; p_warehouse_id?: string };
        Returns: {
          closing: number;
          closing_value: number;
          name: string;
          opening: number;
          product_id: string;
          qty_in: number;
          qty_out: number;
          sku: string;
          unit: string;
        }[];
      };
      report_stock_valuation: {
        Args: { p_as_of?: string; p_org_id: string; p_warehouse_id?: string };
        Returns: {
          avg_cost: number;
          category: string;
          name: string;
          product_id: string;
          qty: number;
          reorder_level: number;
          sku: string;
          unit: string;
          value: number;
        }[];
      };
      report_trade: {
        Args: { p_from: string; p_group: string; p_org_id: string; p_side: string; p_to: string };
        Returns: {
          cost: number;
          doc_count: number;
          key: string;
          label: string;
          margin: number;
          profit: number;
          qty: number;
          sub: string;
          tax: number;
          total: number;
          unit: string;
          value: number;
        }[];
      };
      report_trade_lines: {
        Args: { p_from: string; p_org_id: string; p_side: string; p_to: string };
        Returns: {
          category_id: string;
          cost: number;
          doc_date: string;
          hs_code: string;
          invoice_id: string;
          kind: Database['public']['Enums']['invoice_kind'];
          line_id: string;
          number: string;
          party_cnic: string;
          party_id: string;
          party_name: string;
          party_ntn: string;
          product_id: string;
          product_name: string;
          product_sku: string;
          qty_base: number;
          tax: number;
          total: number;
          unit_code: string;
          value: number;
          withheld: number;
        }[];
      };
      report_withholding: {
        Args: {
          p_direction?: Database['public']['Enums']['payment_direction'];
          p_from: string;
          p_org_id: string;
          p_to: string;
        };
        Returns: {
          amount: number;
          method: string;
          number: string;
          party_id: string;
          party_name: string;
          party_ntn: string;
          payment_date: string;
          payment_id: string;
          reference: string;
          withheld: number;
        }[];
      };
      reset_organization_data: {
        Args: { p_confirm_name: string; p_include_master?: boolean; p_org_id: string };
        Returns: Json;
      };
      resolve_tax_rules: {
        Args: {
          p_buyer_status: Database['public']['Enums']['party_tax_status'];
          p_date: string;
          p_doc_kind: string;
          p_org_id: string;
          p_product_id: string;
        };
        Returns: {
          amount_per_unit: number;
          code: string;
          is_exempt: boolean;
          kind: Database['public']['Enums']['tax_kind'];
          name: string;
          rate: number;
          rule_id: string;
          rule_qty_factor: number;
          sort_order: number;
          tax_type_id: string;
          treatment: Database['public']['Enums']['tax_treatment'];
          unit_id: string;
        }[];
      };
      reverse_production: {
        Args: { p_order_id: string; p_reason: string };
        Returns: {
          completed_at: string | null;
          completed_by: string | null;
          created_at: string;
          created_by: string | null;
          doc_date: string;
          extra_cost: number;
          id: string;
          material_cost: number | null;
          notes: string | null;
          number: string | null;
          organization_id: string;
          output_qty: number;
          output_unit_id: string;
          product_id: string;
          qty_base: number;
          recipe_id: string;
          reverse_date: string | null;
          reverse_reason: string | null;
          reversed_at: string | null;
          reversed_by: string | null;
          status: Database['public']['Enums']['production_status'];
          total_cost: number | null;
          unit_cost: number | null;
          unit_factor: number;
          updated_at: string;
          updated_by: string | null;
          warehouse_id: string;
        };
        SetofOptions: {
          from: '*';
          to: 'production_orders';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      revoke_invitation: { Args: { p_invitation_id: string }; Returns: undefined };
      role_org_ids: {
        Args: { p_roles: Database['public']['Enums']['org_role'][] };
        Returns: string[];
      };
      save_document_settings: { Args: { p: Json; p_org_id: string }; Returns: Json };
      save_einvoice_settings: {
        Args: {
          p_auto_submit?: boolean;
          p_default_scenario?: string;
          p_enabled: boolean;
          p_environment: string;
          p_org_id: string;
        };
        Returns: {
          auto_submit: boolean;
          created_at: string;
          default_scenario: string | null;
          enabled: boolean;
          environment: string;
          organization_id: string;
          updated_at: string;
          updated_by: string | null;
        };
        SetofOptions: {
          from: '*';
          to: 'einvoice_settings';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      save_invoice: {
        Args: { p_payload: Json };
        Returns: {
          amount_paid: number;
          balance: number | null;
          buyer_status: Database['public']['Enums']['party_tax_status'] | null;
          cancel_reason: string | null;
          cancelled_at: string | null;
          cancelled_by: string | null;
          converted_from_id: string | null;
          created_at: string;
          created_by: string | null;
          credited_total: number;
          doc_date: string;
          due_date: string | null;
          fbr_environment: string | null;
          fbr_invoice_number: string | null;
          fbr_submitted_at: string | null;
          fiscal_year: number | null;
          grand_total: number;
          id: string;
          kind: Database['public']['Enums']['invoice_kind'];
          notes: string | null;
          number: string | null;
          organization_id: string;
          original_invoice_id: string | null;
          party_id: string;
          party_snapshot: Json | null;
          posted_at: string | null;
          posted_by: string | null;
          price_includes_tax: boolean;
          status: Database['public']['Enums']['invoice_status'];
          supplier_reference: string | null;
          tax_total: number;
          terms: string | null;
          updated_at: string;
          updated_by: string | null;
          value_total: number;
          warehouse_id: string | null;
          withheld_total: number;
        };
        SetofOptions: {
          from: '*';
          to: 'invoices';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      save_production_order: {
        Args: { p: Json };
        Returns: {
          completed_at: string | null;
          completed_by: string | null;
          created_at: string;
          created_by: string | null;
          doc_date: string;
          extra_cost: number;
          id: string;
          material_cost: number | null;
          notes: string | null;
          number: string | null;
          organization_id: string;
          output_qty: number;
          output_unit_id: string;
          product_id: string;
          qty_base: number;
          recipe_id: string;
          reverse_date: string | null;
          reverse_reason: string | null;
          reversed_at: string | null;
          reversed_by: string | null;
          status: Database['public']['Enums']['production_status'];
          total_cost: number | null;
          unit_cost: number | null;
          unit_factor: number;
          updated_at: string;
          updated_by: string | null;
          warehouse_id: string;
        };
        SetofOptions: {
          from: '*';
          to: 'production_orders';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      save_recipe: {
        Args: { p: Json };
        Returns: {
          created_at: string;
          created_by: string | null;
          id: string;
          is_active: boolean;
          notes: string | null;
          organization_id: string;
          output_factor: number;
          output_qty: number;
          output_qty_base: number;
          output_unit_id: string;
          product_id: string;
          updated_at: string;
          updated_by: string | null;
          version: number;
        };
        SetofOptions: {
          from: '*';
          to: 'recipes';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      save_trip: {
        Args: { p: Json };
        Returns: {
          cancel_reason: string | null;
          cancelled_at: string | null;
          cancelled_by: string | null;
          completed_at: string | null;
          completed_by: string | null;
          created_at: string;
          created_by: string | null;
          dispatched_at: string | null;
          dispatched_by: string | null;
          driver_name: string | null;
          driver_phone: string | null;
          id: string;
          notes: string | null;
          number: string;
          odometer_end: number | null;
          odometer_start: number | null;
          organization_id: string;
          route: string | null;
          status: Database['public']['Enums']['trip_status'];
          trip_date: string;
          updated_at: string;
          updated_by: string | null;
          vehicle_id: string;
          warehouse_id: string | null;
        };
        SetofOptions: {
          from: '*';
          to: 'trips';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      save_trip_expenses: {
        Args: { p_expenses: Json; p_trip_id: string };
        Returns: {
          cancel_reason: string | null;
          cancelled_at: string | null;
          cancelled_by: string | null;
          completed_at: string | null;
          completed_by: string | null;
          created_at: string;
          created_by: string | null;
          dispatched_at: string | null;
          dispatched_by: string | null;
          driver_name: string | null;
          driver_phone: string | null;
          id: string;
          notes: string | null;
          number: string;
          odometer_end: number | null;
          odometer_start: number | null;
          organization_id: string;
          route: string | null;
          status: Database['public']['Enums']['trip_status'];
          trip_date: string;
          updated_at: string;
          updated_by: string | null;
          vehicle_id: string;
          warehouse_id: string | null;
        };
        SetofOptions: {
          from: '*';
          to: 'trips';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      seed_default_taxes: {
        Args: { p_further_rate: number; p_org_id: string; p_sales_rate: number };
        Returns: undefined;
      };
      seed_organization_defaults: { Args: { p_org_id: string }; Returns: undefined };
      set_active_organization: { Args: { p_org_id: string }; Returns: undefined };
      set_einvoice_token: {
        Args: { p_environment: string; p_org_id: string; p_token: string };
        Returns: undefined;
      };
      set_recipe_active: {
        Args: { p_active: boolean; p_recipe_id: string };
        Returns: {
          created_at: string;
          created_by: string | null;
          id: string;
          is_active: boolean;
          notes: string | null;
          organization_id: string;
          output_factor: number;
          output_qty: number;
          output_qty_base: number;
          output_unit_id: string;
          product_id: string;
          updated_at: string;
          updated_by: string | null;
          version: number;
        };
        SetofOptions: {
          from: '*';
          to: 'recipes';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      shares_org_with: { Args: { p_user_id: string }; Returns: boolean };
      storage_org_id: { Args: { p_name: string }; Returns: string };
      tax_scope_key: {
        Args: {
          p_buyer: Database['public']['Enums']['party_tax_status'];
          p_category: Database['public']['Enums']['tax_category'];
        };
        Returns: string;
      };
      to_base_qty: {
        Args: { p_product_id: string; p_qty: number; p_unit_id: string };
        Returns: number;
      };
      transfer_stock: {
        Args: {
          p_date?: string;
          p_from_warehouse_id: string;
          p_org_id: string;
          p_product_id: string;
          p_qty: number;
          p_reason?: string;
          p_to_warehouse_id: string;
          p_unit_id: string;
        };
        Returns: string;
      };
      void_payment: {
        Args: { p_payment_id: string; p_reason: string };
        Returns: {
          allocated_total: number;
          amount: number;
          bank_account: string | null;
          created_at: string;
          created_by: string | null;
          direction: Database['public']['Enums']['payment_direction'];
          fiscal_year: number;
          id: string;
          method: Database['public']['Enums']['payment_method'];
          notes: string | null;
          number: string;
          organization_id: string;
          party_id: string;
          payment_date: string;
          reference: string | null;
          status: Database['public']['Enums']['payment_status'];
          unallocated: number | null;
          updated_at: string;
          updated_by: string | null;
          void_reason: string | null;
          voided_at: string | null;
          voided_by: string | null;
          withheld_amount: number;
        };
        SetofOptions: {
          from: '*';
          to: 'payments';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      weighted_average_cost: {
        Args: { p_in_cost: number; p_in_qty: number; p_old_avg: number; p_old_qty: number };
        Returns: number;
      };
      write_invoice_line: {
        Args: {
          p_buyer: Database['public']['Enums']['party_tax_status'];
          p_inv: Omit<
            Database['public']['Tables']['invoices']['Row'],
            Database['public']['Tables']['invoices']['ComputedFields']
          >;
          p_line: Json;
          p_line_no: number;
          p_tax_date: string;
        };
        Returns: {
          created_at: string;
          created_by: string | null;
          description: string | null;
          discount: number;
          hs_code: string | null;
          id: string;
          invoice_id: string;
          line_no: number;
          line_total: number;
          organization_id: string;
          original_line_id: string | null;
          product_id: string;
          product_name: string | null;
          product_sku: string | null;
          qty: number;
          qty_base: number;
          rate: number;
          tax_total: number;
          unit_code: string | null;
          unit_cost: number | null;
          unit_factor: number;
          unit_id: string;
          uom_code: string | null;
          updated_at: string;
          updated_by: string | null;
          value: number;
          withheld_total: number;
        };
        SetofOptions: {
          from: '*';
          to: 'invoice_lines';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      write_trip_expenses: {
        Args: {
          p: Json;
          p_trip: Omit<
            Database['public']['Tables']['trips']['Row'],
            Database['public']['Tables']['trips']['ComputedFields']
          >;
        };
        Returns: undefined;
      };
    };
    Enums: {
      audit_action: 'insert' | 'update' | 'delete';
      balance_direction: 'receivable' | 'payable';
      delivery_status: 'pending' | 'delivered' | 'failed';
      invoice_kind: 'sale' | 'purchase' | 'quotation' | 'credit_note' | 'debit_note';
      invoice_status: 'draft' | 'posted' | 'partially_paid' | 'paid' | 'cancelled' | 'converted';
      member_status: 'active' | 'disabled';
      org_role: 'owner' | 'admin' | 'accountant' | 'operations' | 'sales' | 'inventory' | 'viewer';
      org_status: 'active' | 'suspended';
      party_tax_status: 'registered' | 'unregistered';
      payment_direction: 'receipt' | 'payment';
      payment_method: 'cash' | 'bank_transfer' | 'cheque' | 'online' | 'card' | 'other';
      payment_status: 'posted' | 'void';
      period_status: 'open' | 'closed';
      production_status: 'draft' | 'completed' | 'reversed';
      stock_movement_type:
        | 'opening'
        | 'adjustment'
        | 'transfer_in'
        | 'transfer_out'
        | 'purchase'
        | 'purchase_return'
        | 'sale'
        | 'sale_return'
        | 'production_in'
        | 'production_out';
      tax_applies_to: 'sales' | 'purchases' | 'both';
      tax_category: 'standard' | 'reduced' | 'exempt' | 'zero_rated' | 'fixed_per_unit';
      tax_kind: 'percentage' | 'per_unit';
      tax_treatment: 'added' | 'withheld';
      trip_status: 'planned' | 'dispatched' | 'completed' | 'cancelled';
      unit_dimension: 'count' | 'mass' | 'volume' | 'length' | 'area';
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, 'public'>];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    ? (DefaultSchema['Tables'] & DefaultSchema['Views'])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema['Enums'] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums']
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums'][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema['Enums']
    ? DefaultSchema['Enums'][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema['CompositeTypes'] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes']
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes'][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema['CompositeTypes']
    ? DefaultSchema['CompositeTypes'][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {
      audit_action: ['insert', 'update', 'delete'],
      balance_direction: ['receivable', 'payable'],
      delivery_status: ['pending', 'delivered', 'failed'],
      invoice_kind: ['sale', 'purchase', 'quotation', 'credit_note', 'debit_note'],
      invoice_status: ['draft', 'posted', 'partially_paid', 'paid', 'cancelled', 'converted'],
      member_status: ['active', 'disabled'],
      org_role: ['owner', 'admin', 'accountant', 'operations', 'sales', 'inventory', 'viewer'],
      org_status: ['active', 'suspended'],
      party_tax_status: ['registered', 'unregistered'],
      payment_direction: ['receipt', 'payment'],
      payment_method: ['cash', 'bank_transfer', 'cheque', 'online', 'card', 'other'],
      payment_status: ['posted', 'void'],
      period_status: ['open', 'closed'],
      production_status: ['draft', 'completed', 'reversed'],
      stock_movement_type: [
        'opening',
        'adjustment',
        'transfer_in',
        'transfer_out',
        'purchase',
        'purchase_return',
        'sale',
        'sale_return',
        'production_in',
        'production_out',
      ],
      tax_applies_to: ['sales', 'purchases', 'both'],
      tax_category: ['standard', 'reduced', 'exempt', 'zero_rated', 'fixed_per_unit'],
      tax_kind: ['percentage', 'per_unit'],
      tax_treatment: ['added', 'withheld'],
      trip_status: ['planned', 'dispatched', 'completed', 'cancelled'],
      unit_dimension: ['count', 'mass', 'volume', 'length', 'area'],
    },
  },
} as const;
