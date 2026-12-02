
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "public": {
          Tables: {
            "audit_logs": {
                  Row: {
                    "action": Database["public"]['Enums']["audit_action"],"actor_id": string | null,"after": Json | null,"at": string,"before": Json | null,"changed_columns": (string)[] | null,"id": number,"organization_id": string | null,"row_id": string | null,"table_name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "action": Database["public"]['Enums']["audit_action"],"actor_id"?: string | null,"after"?: Json | null,"at"?: string,"before"?: Json | null,"changed_columns"?: (string)[] | null,"id"?: never,"organization_id"?: string | null,"row_id"?: string | null,"table_name": string
                  }
                  Update: {
                    "action"?: Database["public"]['Enums']["audit_action"],"actor_id"?: string | null,"after"?: Json | null,"at"?: string,"before"?: Json | null,"changed_columns"?: (string)[] | null,"id"?: never,"organization_id"?: string | null,"row_id"?: string | null,"table_name"?: string
                  }
                  Relationships: [
                    
                  ]
                },"document_sequences": {
                  Row: {
                    "doc_type": string,"fiscal_year": number,"last_value": number,"organization_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "doc_type": string,"fiscal_year": number,"last_value"?: number,"organization_id": string,"updated_at"?: string
                  }
                  Update: {
                    "doc_type"?: string,"fiscal_year"?: number,"last_value"?: number,"organization_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "document_sequences_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"invitations": {
                  Row: {
                    "accepted_at": string | null,"accepted_by": string | null,"created_at": string,"created_by": string | null,"email": string,"expires_at": string,"id": string,"invited_by": string | null,"organization_id": string,"revoked_at": string | null,"role": Database["public"]['Enums']["org_role"],"token_hash": string,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "accepted_at"?: string | null,"accepted_by"?: string | null,"created_at"?: string,"created_by"?: string | null,"email": string,"expires_at"?: string,"id"?: string,"invited_by"?: string | null,"organization_id": string,"revoked_at"?: string | null,"role": Database["public"]['Enums']["org_role"],"token_hash": string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "accepted_at"?: string | null,"accepted_by"?: string | null,"created_at"?: string,"created_by"?: string | null,"email"?: string,"expires_at"?: string,"id"?: string,"invited_by"?: string | null,"organization_id"?: string,"revoked_at"?: string | null,"role"?: Database["public"]['Enums']["org_role"],"token_hash"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "invitations_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"organization_members": {
                  Row: {
                    "created_at": string,"created_by": string | null,"id": string,"organization_id": string,"role": Database["public"]['Enums']["org_role"],"status": Database["public"]['Enums']["member_status"],"updated_at": string,"updated_by": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"organization_id": string,"role": Database["public"]['Enums']["org_role"],"status"?: Database["public"]['Enums']["member_status"],"updated_at"?: string,"updated_by"?: string | null,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"organization_id"?: string,"role"?: Database["public"]['Enums']["org_role"],"status"?: Database["public"]['Enums']["member_status"],"updated_at"?: string,"updated_by"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "organization_members_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"organizations": {
                  Row: {
                    "address": NonNullable<Json>,"created_at": string,"created_by": string | null,"currency_code": string,"deleted_at": string | null,"fiscal_year_start_month": number,"id": string,"invoice_prefix": string,"legal_name": string | null,"locale": string,"logo_path": string | null,"name": string,"ntn": string | null,"onboarding_completed": boolean,"plan_id": string,"settings": NonNullable<Json>,"slug": string,"status": Database["public"]['Enums']["org_status"],"strn": string | null,"timezone": string,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "address"?: NonNullable<Json>,"created_at"?: string,"created_by"?: string | null,"currency_code"?: string,"deleted_at"?: string | null,"fiscal_year_start_month"?: number,"id"?: string,"invoice_prefix"?: string,"legal_name"?: string | null,"locale"?: string,"logo_path"?: string | null,"name": string,"ntn"?: string | null,"onboarding_completed"?: boolean,"plan_id": string,"settings"?: NonNullable<Json>,"slug": string,"status"?: Database["public"]['Enums']["org_status"],"strn"?: string | null,"timezone"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "address"?: NonNullable<Json>,"created_at"?: string,"created_by"?: string | null,"currency_code"?: string,"deleted_at"?: string | null,"fiscal_year_start_month"?: number,"id"?: string,"invoice_prefix"?: string,"legal_name"?: string | null,"locale"?: string,"logo_path"?: string | null,"name"?: string,"ntn"?: string | null,"onboarding_completed"?: boolean,"plan_id"?: string,"settings"?: NonNullable<Json>,"slug"?: string,"status"?: Database["public"]['Enums']["org_status"],"strn"?: string | null,"timezone"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "organizations_plan_id_fkey"
      columns: ["plan_id"]
isOneToOne: false
      referencedRelation: "plans"
      referencedColumns: ["id"]
    }
                  ]
                },"plans": {
                  Row: {
                    "code": string,"created_at": string,"created_by": string | null,"id": string,"is_default": boolean,"max_invoices_per_month": number,"max_products": number,"max_storage_mb": number,"max_users": number,"name": string,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "code": string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"is_default"?: boolean,"max_invoices_per_month": number,"max_products": number,"max_storage_mb": number,"max_users": number,"name": string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "code"?: string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"is_default"?: boolean,"max_invoices_per_month"?: number,"max_products"?: number,"max_storage_mb"?: number,"max_users"?: number,"name"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"platform_admins": {
                  Row: {
                    "created_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"profiles": {
                  Row: {
                    "avatar_path": string | null,"created_at": string,"created_by": string | null,"full_name": string | null,"id": string,"last_active_org_id": string | null,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "avatar_path"?: string | null,"created_at"?: string,"created_by"?: string | null,"full_name"?: string | null,"id": string,"last_active_org_id"?: string | null,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "avatar_path"?: string | null,"created_at"?: string,"created_by"?: string | null,"full_name"?: string | null,"id"?: string,"last_active_org_id"?: string | null,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "profiles_last_active_org_id_fkey"
      columns: ["last_active_org_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "accept_invitation":
{ Args: { "p_token": string }; Returns: {
              "address": NonNullable<Json>,
"created_at": string,
"created_by": string | null,
"currency_code": string,
"deleted_at": string | null,
"fiscal_year_start_month": number,
"id": string,
"invoice_prefix": string,
"legal_name": string | null,
"locale": string,
"logo_path": string | null,
"name": string,
"ntn": string | null,
"onboarding_completed": boolean,
"plan_id": string,
"settings": NonNullable<Json>,
"slug": string,
"status": Database["public"]['Enums']["org_status"],
"strn": string | null,
"timezone": string,
"updated_at": string,
"updated_by": string | null
            }
                          SetofOptions: {
        from: "*"
        to: "organizations"
        isOneToOne: true
        isSetofReturn: false
      } },
"change_member_role":
{ Args: { "p_member_id": string,"p_role": Database["public"]['Enums']["org_role"] }; Returns: {
              "created_at": string,
"created_by": string | null,
"id": string,
"organization_id": string,
"role": Database["public"]['Enums']["org_role"],
"status": Database["public"]['Enums']["member_status"],
"updated_at": string,
"updated_by": string | null,
"user_id": string
            }
                          SetofOptions: {
        from: "*"
        to: "organization_members"
        isOneToOne: true
        isSetofReturn: false
      } },
"create_invitation":
{ Args: { "p_email": string,"p_org_id": string,"p_role": Database["public"]['Enums']["org_role"] }; Returns: {
              "expires_at": string,"invitation_id": string,"token": string
            }[]
                           },
"create_organization":
{ Args: { "p_address"?: Json,"p_currency_code"?: string,"p_default_further_tax_rate"?: number,"p_default_sales_tax_rate"?: number,"p_fiscal_year_start_month"?: number,"p_invoice_prefix"?: string,"p_legal_name"?: string,"p_locale"?: string,"p_name": string,"p_ntn"?: string,"p_slug": string,"p_strn"?: string,"p_timezone"?: string }; Returns: {
              "address": NonNullable<Json>,
"created_at": string,
"created_by": string | null,
"currency_code": string,
"deleted_at": string | null,
"fiscal_year_start_month": number,
"id": string,
"invoice_prefix": string,
"legal_name": string | null,
"locale": string,
"logo_path": string | null,
"name": string,
"ntn": string | null,
"onboarding_completed": boolean,
"plan_id": string,
"settings": NonNullable<Json>,
"slug": string,
"status": Database["public"]['Enums']["org_status"],
"strn": string | null,
"timezone": string,
"updated_at": string,
"updated_by": string | null
            }
                          SetofOptions: {
        from: "*"
        to: "organizations"
        isOneToOne: true
        isSetofReturn: false
      } },
"current_org_role":
{ Args: { "p_org_id": string }; Returns: Database["public"]['Enums']["org_role"]
                           },
"fiscal_year_of":
{ Args: { "p_date": string,"p_start_month": number }; Returns: number
                           },
"get_invitation_preview":
{ Args: { "p_token": string }; Returns: {
              "email": string,"is_valid": boolean,"organization_name": string,"role": Database["public"]['Enums']["org_role"]
            }[]
                           },
"has_org_role":
{ Args: { "p_org_id": string,"p_roles": (Database["public"]['Enums']["org_role"])[] }; Returns: boolean
                           },
"is_org_member":
{ Args: { "p_min_role"?: Database["public"]['Enums']["org_role"],"p_org_id": string }; Returns: boolean
                           },
"is_platform_admin":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"my_organizations":
{ Args: Record<PropertyKey, never>; Returns: {
              "currency_code": string,"id": string,"locale": string,"logo_path": string,"member_status": Database["public"]['Enums']["member_status"],"name": string,"org_status": Database["public"]['Enums']["org_status"],"role": Database["public"]['Enums']["org_role"],"slug": string,"timezone": string
            }[]
                           },
"next_document_number":
{ Args: { "p_doc_date": string,"p_doc_type": string,"p_org_id": string }; Returns: string
                           },
"org_member_directory":
{ Args: { "p_org_id": string }; Returns: {
              "avatar_path": string,"email": string,"full_name": string,"joined_at": string,"member_id": string,"role": Database["public"]['Enums']["org_role"],"status": Database["public"]['Enums']["member_status"],"user_id": string
            }[]
                           },
"org_role_rank":
{ Args: { "p_role": Database["public"]['Enums']["org_role"] }; Returns: number
                           },
"remove_member":
{ Args: { "p_member_id": string }; Returns: undefined
                           },
"revoke_invitation":
{ Args: { "p_invitation_id": string }; Returns: undefined
                           },
"set_active_organization":
{ Args: { "p_org_id": string }; Returns: undefined
                           },
"shares_org_with":
{ Args: { "p_user_id": string }; Returns: boolean
                           },
"storage_org_id":
{ Args: { "p_name": string }; Returns: string
                           }
          }
          Enums: {
            "audit_action": "insert"|"update"|"delete","member_status": "active"|"disabled","org_role": "owner"|"admin"|"accountant"|"sales"|"inventory"|"viewer","org_status": "active"|"suspended"
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "public": {
          Enums: {
            "audit_action": ["insert", "update", "delete"],"member_status": ["active", "disabled"],"org_role": ["owner", "admin", "accountant", "sales", "inventory", "viewer"],"org_status": ["active", "suspended"]
          }
        }
} as const
