// Gerado pelo Supabase CLI com npm run booking:types.

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {

  "booking": {
          Tables: {
            "admin_agenda_commands": {
                  Row: {
                    "actor_id": string,"expires_at": string,"key": string,"payload_digest": string,"professional_id": string | null,"result": NonNullable<Json>
                  }
                  ComputedFields: never
                  Insert: {
                    "actor_id": string,"expires_at": string,"key": string,"payload_digest": string,"professional_id"?: string | null,"result": NonNullable<Json>
                  }
                  Update: {
                    "actor_id"?: string,"expires_at"?: string,"key"?: string,"payload_digest"?: string,"professional_id"?: string | null,"result"?: NonNullable<Json>
                  }
                  Relationships: [
                    {
      foreignKeyName: "admin_agenda_commands_professional_id_fkey"
      columns: ["professional_id"]
isOneToOne: false
      referencedRelation: "professionals"
      referencedColumns: ["id"]
    }
                  ]
                },"admin_closed_attempts": {
                  Row: {
                    "actor_id": string,"expires_at": string,"key": string
                  }
                  ComputedFields: never
                  Insert: {
                    "actor_id": string,"expires_at": string,"key": string
                  }
                  Update: {
                    "actor_id"?: string,"expires_at"?: string,"key"?: string
                  }
                  Relationships: [

                  ]
                },"admin_users": {
                  Row: {
                    "active": boolean,"created_at": string,"permissions": (string)[],"professional_id": string | null,"role": Database["booking"]['Enums']["admin_role"],"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"created_at"?: string,"permissions"?: (string)[],"professional_id"?: string | null,"role": Database["booking"]['Enums']["admin_role"],"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "active"?: boolean,"created_at"?: string,"permissions"?: (string)[],"professional_id"?: string | null,"role"?: Database["booking"]['Enums']["admin_role"],"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "admin_users_professional_id_fkey"
      columns: ["professional_id"]
isOneToOne: false
      referencedRelation: "professionals"
      referencedColumns: ["id"]
    }
                  ]
                },"appointment_events": {
                  Row: {
                    "actor_id": string | null,"appointment_id": string,"created_at": string,"event_type": string,"id": string,"next_status": Database["booking"]['Enums']["appointment_status"],"previous_status": Database["booking"]['Enums']["appointment_status"] | null
                  }
                  ComputedFields: never
                  Insert: {
                    "actor_id"?: string | null,"appointment_id": string,"created_at"?: string,"event_type": string,"id"?: string,"next_status": Database["booking"]['Enums']["appointment_status"],"previous_status"?: Database["booking"]['Enums']["appointment_status"] | null
                  }
                  Update: {
                    "actor_id"?: string | null,"appointment_id"?: string,"created_at"?: string,"event_type"?: string,"id"?: string,"next_status"?: Database["booking"]['Enums']["appointment_status"],"previous_status"?: Database["booking"]['Enums']["appointment_status"] | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "appointment_events_appointment_id_fkey"
      columns: ["appointment_id"]
isOneToOne: false
      referencedRelation: "appointments"
      referencedColumns: ["id"]
    }
                  ]
                },"appointments": {
                  Row: {
                    "created_at": string,"ends_at": string,"id": string,"lineage_id": string,"occupied": unknown,"patient_id": string,"privacy_notice_version": string,"professional_id": string,"protocol": string,"rescheduled_from": string | null,"service_id": string,"source": string,"starts_at": string,"status": Database["booking"]['Enums']["appointment_status"],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"ends_at": string,"id"?: string,"lineage_id": string,"occupied": unknown,"patient_id": string,"privacy_notice_version": string,"professional_id": string,"protocol": string,"rescheduled_from"?: string | null,"service_id": string,"source": string,"starts_at": string,"status"?: Database["booking"]['Enums']["appointment_status"],"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"ends_at"?: string,"id"?: string,"lineage_id"?: string,"occupied"?: unknown,"patient_id"?: string,"privacy_notice_version"?: string,"professional_id"?: string,"protocol"?: string,"rescheduled_from"?: string | null,"service_id"?: string,"source"?: string,"starts_at"?: string,"status"?: Database["booking"]['Enums']["appointment_status"],"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "appointment_lineage_fk"
      columns: ["lineage_id"]
isOneToOne: false
      referencedRelation: "appointments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "appointments_patient_id_fkey"
      columns: ["patient_id"]
isOneToOne: false
      referencedRelation: "patients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "appointments_professional_id_fkey"
      columns: ["professional_id"]
isOneToOne: false
      referencedRelation: "professionals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "appointments_rescheduled_from_fkey"
      columns: ["rescheduled_from"]
isOneToOne: true
      referencedRelation: "appointments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "appointments_service_id_fkey"
      columns: ["service_id"]
isOneToOne: false
      referencedRelation: "services"
      referencedColumns: ["id"]
    }
                  ]
                },"audit_logs": {
                  Row: {
                    "action": string,"actor_id": string,"agenda_details": Json | null,"correlation_id": string | null,"created_at": string,"id": string,"outcome": string | null,"session_digest": string | null,"subject_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"actor_id": string,"agenda_details"?: Json | null,"correlation_id"?: string | null,"created_at"?: string,"id"?: string,"outcome"?: string | null,"session_digest"?: string | null,"subject_id": string
                  }
                  Update: {
                    "action"?: string,"actor_id"?: string,"agenda_details"?: Json | null,"correlation_id"?: string | null,"created_at"?: string,"id"?: string,"outcome"?: string | null,"session_digest"?: string | null,"subject_id"?: string
                  }
                  Relationships: [

                  ]
                },"clinic_settings": {
                  Row: {
                    "booking_enabled": boolean,"contact_retention_days": number | null,"created_at": string,"display_name": string,"id": string,"idempotency_hours": number,"maximum_days": number,"minimum_notice_minutes": number,"no_show_grace_minutes": number,"pending_occupies": boolean,"privacy_notice_version": string,"slot_step_minutes": number,"test_environment": boolean,"timezone": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "booking_enabled"?: boolean,"contact_retention_days"?: number | null,"created_at"?: string,"display_name": string,"id"?: string,"idempotency_hours": number,"maximum_days": number,"minimum_notice_minutes": number,"no_show_grace_minutes"?: number,"pending_occupies"?: boolean,"privacy_notice_version": string,"slot_step_minutes": number,"test_environment"?: boolean,"timezone"?: string,"updated_at"?: string
                  }
                  Update: {
                    "booking_enabled"?: boolean,"contact_retention_days"?: number | null,"created_at"?: string,"display_name"?: string,"id"?: string,"idempotency_hours"?: number,"maximum_days"?: number,"minimum_notice_minutes"?: number,"no_show_grace_minutes"?: number,"pending_occupies"?: boolean,"privacy_notice_version"?: string,"slot_step_minutes"?: number,"test_environment"?: boolean,"timezone"?: string,"updated_at"?: string
                  }
                  Relationships: [

                  ]
                },"clinical_anamneses": {
                  Row: {
                    "author_id": string,"content": NonNullable<Json>,"created_at": string,"id": string,"patient_id": string,"professional_id": string,"schema_version": number,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "author_id": string,"content": NonNullable<Json>,"created_at"?: string,"id"?: string,"patient_id": string,"professional_id": string,"schema_version"?: number,"version": number
                  }
                  Update: {
                    "author_id"?: string,"content"?: NonNullable<Json>,"created_at"?: string,"id"?: string,"patient_id"?: string,"professional_id"?: string,"schema_version"?: number,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "clinical_anamneses_patient_id_fkey"
      columns: ["patient_id"]
isOneToOne: false
      referencedRelation: "patients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "clinical_anamneses_professional_id_fkey"
      columns: ["professional_id"]
isOneToOne: false
      referencedRelation: "professionals"
      referencedColumns: ["id"]
    }
                  ]
                },"clinical_commands": {
                  Row: {
                    "actor_id": string,"digest": string,"expires_at": string,"key": string,"result": string
                  }
                  ComputedFields: never
                  Insert: {
                    "actor_id": string,"digest": string,"expires_at": string,"key": string,"result": string
                  }
                  Update: {
                    "actor_id"?: string,"digest"?: string,"expires_at"?: string,"key"?: string,"result"?: string
                  }
                  Relationships: [

                  ]
                },"clinical_document_versions": {
                  Row: {
                    "author_id": string,"created_at": string,"document_id": string,"operation": string,"reason": string | null,"snapshot": NonNullable<Json>,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "author_id": string,"created_at"?: string,"document_id": string,"operation": string,"reason"?: string | null,"snapshot": NonNullable<Json>,"version": number
                  }
                  Update: {
                    "author_id"?: string,"created_at"?: string,"document_id"?: string,"operation"?: string,"reason"?: string | null,"snapshot"?: NonNullable<Json>,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "clinical_document_versions_document_id_fkey"
      columns: ["document_id"]
isOneToOne: false
      referencedRelation: "clinical_documents"
      referencedColumns: ["id"]
    }
                  ]
                },"clinical_documents": {
                  Row: {
                    "appointment_id": string,"author_id": string,"content": NonNullable<Json>,"created_at": string,"facts": NonNullable<Json>,"id": string,"issued_at": string | null,"kind": string,"patient_id": string,"professional_id": string,"record_id": string | null,"replaces_id": string | null,"state": string,"version": number,"document_snapshot": Json | null
                  }
                  ComputedFields: "document_snapshot"
                  Insert: {
                    "appointment_id": string,"author_id": string,"content": NonNullable<Json>,"created_at"?: string,"facts": NonNullable<Json>,"id"?: string,"issued_at"?: string | null,"kind": string,"patient_id": string,"professional_id": string,"record_id"?: string | null,"replaces_id"?: string | null,"state"?: string,"version"?: number
                  }
                  Update: {
                    "appointment_id"?: string,"author_id"?: string,"content"?: NonNullable<Json>,"created_at"?: string,"facts"?: NonNullable<Json>,"id"?: string,"issued_at"?: string | null,"kind"?: string,"patient_id"?: string,"professional_id"?: string,"record_id"?: string | null,"replaces_id"?: string | null,"state"?: string,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "clinical_documents_appointment_id_fkey"
      columns: ["appointment_id"]
isOneToOne: false
      referencedRelation: "appointments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "clinical_documents_patient_id_fkey"
      columns: ["patient_id"]
isOneToOne: false
      referencedRelation: "patients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "clinical_documents_professional_id_fkey"
      columns: ["professional_id"]
isOneToOne: false
      referencedRelation: "professionals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "clinical_documents_record_id_fkey"
      columns: ["record_id"]
isOneToOne: false
      referencedRelation: "clinical_records"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "clinical_documents_replaces_id_fkey"
      columns: ["replaces_id"]
isOneToOne: true
      referencedRelation: "clinical_documents"
      referencedColumns: ["id"]
    }
                  ]
                },"clinical_record_versions": {
                  Row: {
                    "author_id": string,"content": NonNullable<Json>,"created_at": string,"operation": string,"record_id": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "author_id": string,"content": NonNullable<Json>,"created_at"?: string,"operation": string,"record_id": string,"version": number
                  }
                  Update: {
                    "author_id"?: string,"content"?: NonNullable<Json>,"created_at"?: string,"operation"?: string,"record_id"?: string,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "clinical_record_versions_record_id_fkey"
      columns: ["record_id"]
isOneToOne: false
      referencedRelation: "clinical_records"
      referencedColumns: ["id"]
    }
                  ]
                },"clinical_records": {
                  Row: {
                    "appointment_id": string | null,"author_id": string,"content": NonNullable<Json>,"created_at": string,"id": string,"parent_id": string | null,"patient_id": string,"professional_id": string,"state": string,"updated_at": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "appointment_id"?: string | null,"author_id": string,"content": NonNullable<Json>,"created_at"?: string,"id"?: string,"parent_id"?: string | null,"patient_id": string,"professional_id": string,"state": string,"updated_at"?: string,"version"?: number
                  }
                  Update: {
                    "appointment_id"?: string | null,"author_id"?: string,"content"?: NonNullable<Json>,"created_at"?: string,"id"?: string,"parent_id"?: string | null,"patient_id"?: string,"professional_id"?: string,"state"?: string,"updated_at"?: string,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "clinical_records_appointment_id_fkey"
      columns: ["appointment_id"]
isOneToOne: false
      referencedRelation: "appointments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "clinical_records_parent_id_fkey"
      columns: ["parent_id"]
isOneToOne: false
      referencedRelation: "clinical_records"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "clinical_records_patient_id_fkey"
      columns: ["patient_id"]
isOneToOne: false
      referencedRelation: "patients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "clinical_records_professional_id_fkey"
      columns: ["professional_id"]
isOneToOne: false
      referencedRelation: "professionals"
      referencedColumns: ["id"]
    }
                  ]
                },"clinical_tooth_events": {
                  Row: {
                    "author_id": string,"condition": string,"created_at": string,"id": string,"notes": string,"record_id": string,"stage": string,"surfaces": (string)[],"tooth": number
                  }
                  ComputedFields: never
                  Insert: {
                    "author_id": string,"condition": string,"created_at"?: string,"id"?: string,"notes": string,"record_id": string,"stage": string,"surfaces": (string)[],"tooth": number
                  }
                  Update: {
                    "author_id"?: string,"condition"?: string,"created_at"?: string,"id"?: string,"notes"?: string,"record_id"?: string,"stage"?: string,"surfaces"?: (string)[],"tooth"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "clinical_tooth_events_record_id_fkey"
      columns: ["record_id"]
isOneToOne: false
      referencedRelation: "clinical_records"
      referencedColumns: ["id"]
    }
                  ]
                },"idempotency_keys": {
                  Row: {
                    "appointment_id": string,"created_at": string,"expires_at": string,"key_digest": string,"request_digest": string
                  }
                  ComputedFields: never
                  Insert: {
                    "appointment_id": string,"created_at"?: string,"expires_at": string,"key_digest": string,"request_digest": string
                  }
                  Update: {
                    "appointment_id"?: string,"created_at"?: string,"expires_at"?: string,"key_digest"?: string,"request_digest"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "idempotency_keys_appointment_id_fkey"
      columns: ["appointment_id"]
isOneToOne: true
      referencedRelation: "appointments"
      referencedColumns: ["id"]
    }
                  ]
                },"patient_registration_commands": {
                  Row: {
                    "actor_id": string,"expires_at": string,"key": string,"payload_digest": string,"result": NonNullable<Json>
                  }
                  ComputedFields: never
                  Insert: {
                    "actor_id": string,"expires_at": string,"key": string,"payload_digest": string,"result": NonNullable<Json>
                  }
                  Update: {
                    "actor_id"?: string,"expires_at"?: string,"key"?: string,"payload_digest"?: string,"result"?: NonNullable<Json>
                  }
                  Relationships: [

                  ]
                },"patients": {
                  Row: {
                    "active": boolean,"address": string | null,"administrative_notes": string | null,"anonymized_at": string | null,"birth_date": string | null,"contact_preference": string,"cpf": string | null,"created_at": string,"email": string | null,"full_name": string | null,"guardian_name": string | null,"guardian_phone": string | null,"id": string,"phone": string | null,"postal_code": string | null,"registration_completed_at": string | null,"social_name": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"address"?: string | null,"administrative_notes"?: string | null,"anonymized_at"?: string | null,"birth_date"?: string | null,"contact_preference"?: string,"cpf"?: string | null,"created_at"?: string,"email"?: string | null,"full_name"?: string | null,"guardian_name"?: string | null,"guardian_phone"?: string | null,"id"?: string,"phone"?: string | null,"postal_code"?: string | null,"registration_completed_at"?: string | null,"social_name"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "active"?: boolean,"address"?: string | null,"administrative_notes"?: string | null,"anonymized_at"?: string | null,"birth_date"?: string | null,"contact_preference"?: string,"cpf"?: string | null,"created_at"?: string,"email"?: string | null,"full_name"?: string | null,"guardian_name"?: string | null,"guardian_phone"?: string | null,"id"?: string,"phone"?: string | null,"postal_code"?: string | null,"registration_completed_at"?: string | null,"social_name"?: string | null,"updated_at"?: string
                  }
                  Relationships: [

                  ]
                },"professional_services": {
                  Row: {
                    "professional_id": string,"service_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "professional_id": string,"service_id": string
                  }
                  Update: {
                    "professional_id"?: string,"service_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "professional_services_professional_id_fkey"
      columns: ["professional_id"]
isOneToOne: false
      referencedRelation: "professionals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "professional_services_service_id_fkey"
      columns: ["service_id"]
isOneToOne: false
      referencedRelation: "services"
      referencedColumns: ["id"]
    }
                  ]
                },"professionals": {
                  Row: {
                    "active": boolean,"created_at": string,"display_name": string,"id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"created_at"?: string,"display_name": string,"id"?: string,"updated_at"?: string
                  }
                  Update: {
                    "active"?: boolean,"created_at"?: string,"display_name"?: string,"id"?: string,"updated_at"?: string
                  }
                  Relationships: [

                  ]
                },"rate_limits": {
                  Row: {
                    "attempts": number,"scope": string,"subject_digest": string,"window_start": string
                  }
                  ComputedFields: never
                  Insert: {
                    "attempts": number,"scope": string,"subject_digest": string,"window_start": string
                  }
                  Update: {
                    "attempts"?: number,"scope"?: string,"subject_digest"?: string,"window_start"?: string
                  }
                  Relationships: [

                  ]
                },"reception_journeys": {
                  Row: {
                    "appointment_id": string,"arrived_at": string,"departure_reason": string | null,"finished_at": string | null,"left_at": string | null,"professional_id": string,"started_at": string | null,"journey_times": Json | null
                  }
                  ComputedFields: "journey_times"
                  Insert: {
                    "appointment_id": string,"arrived_at": string,"departure_reason"?: string | null,"finished_at"?: string | null,"left_at"?: string | null,"professional_id": string,"started_at"?: string | null
                  }
                  Update: {
                    "appointment_id"?: string,"arrived_at"?: string,"departure_reason"?: string | null,"finished_at"?: string | null,"left_at"?: string | null,"professional_id"?: string,"started_at"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "reception_journeys_appointment_id_fkey"
      columns: ["appointment_id"]
isOneToOne: true
      referencedRelation: "appointments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "reception_journeys_professional_id_fkey"
      columns: ["professional_id"]
isOneToOne: false
      referencedRelation: "professionals"
      referencedColumns: ["id"]
    }
                  ]
                },"schedule_blocks": {
                  Row: {
                    "active": boolean,"created_at": string,"ends_at": string,"id": string,"kind": string,"occupied": unknown,"professional_id": string | null,"starts_at": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"created_at"?: string,"ends_at": string,"id"?: string,"kind": string,"occupied"?: never,"professional_id"?: string | null,"starts_at": string,"updated_at"?: string
                  }
                  Update: {
                    "active"?: boolean,"created_at"?: string,"ends_at"?: string,"id"?: string,"kind"?: string,"occupied"?: never,"professional_id"?: string | null,"starts_at"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "schedule_blocks_professional_id_fkey"
      columns: ["professional_id"]
isOneToOne: false
      referencedRelation: "professionals"
      referencedColumns: ["id"]
    }
                  ]
                },"services": {
                  Row: {
                    "active": boolean,"after_minutes": number,"before_minutes": number,"created_at": string,"display_name": string,"duration_minutes": number,"id": string,"online": boolean,"slug": string,"treatment_slug": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"after_minutes"?: number,"before_minutes"?: number,"created_at"?: string,"display_name": string,"duration_minutes": number,"id"?: string,"online"?: boolean,"slug": string,"treatment_slug"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "active"?: boolean,"after_minutes"?: number,"before_minutes"?: number,"created_at"?: string,"display_name"?: string,"duration_minutes"?: number,"id"?: string,"online"?: boolean,"slug"?: string,"treatment_slug"?: string | null,"updated_at"?: string
                  }
                  Relationships: [

                  ]
                },"treatment_budget_versions": {
                  Row: {
                    "acceptance": Json | null,"author_id": string,"budget_id": string,"created_at": string,"operation": string,"reason": string | null,"status": string,"terms": NonNullable<Json>,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "acceptance"?: Json | null,"author_id": string,"budget_id": string,"created_at"?: string,"operation": string,"reason"?: string | null,"status": string,"terms": NonNullable<Json>,"version": number
                  }
                  Update: {
                    "acceptance"?: Json | null,"author_id"?: string,"budget_id"?: string,"created_at"?: string,"operation"?: string,"reason"?: string | null,"status"?: string,"terms"?: NonNullable<Json>,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "treatment_budget_versions_budget_id_fkey"
      columns: ["budget_id"]
isOneToOne: false
      referencedRelation: "treatment_budgets"
      referencedColumns: ["id"]
    }
                  ]
                },"treatment_budgets": {
                  Row: {
                    "author_id": string,"created_at": string,"id": string,"plan_id": string,"replaces_id": string | null,"status": string,"superseded_by": string | null,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "author_id": string,"created_at"?: string,"id"?: string,"plan_id": string,"replaces_id"?: string | null,"status"?: string,"superseded_by"?: string | null,"version"?: number
                  }
                  Update: {
                    "author_id"?: string,"created_at"?: string,"id"?: string,"plan_id"?: string,"replaces_id"?: string | null,"status"?: string,"superseded_by"?: string | null,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "treatment_budgets_plan_id_fkey"
      columns: ["plan_id"]
isOneToOne: false
      referencedRelation: "treatment_plans"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "treatment_budgets_replaces_id_fkey"
      columns: ["replaces_id"]
isOneToOne: true
      referencedRelation: "treatment_budgets"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "treatment_budgets_superseded_by_fkey"
      columns: ["superseded_by"]
isOneToOne: false
      referencedRelation: "treatment_budgets"
      referencedColumns: ["id"]
    }
                  ]
                },"treatment_plan_items": {
                  Row: {
                    "id": string,"notes": string,"performance_record_id": string | null,"performed_at": string | null,"performed_by": string | null,"plan_id": string,"priority": string,"procedure_id": string,"quantity": number,"stage": number,"surfaces": (string)[],"tooth": number | null,"tooth_event_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: string,"notes": string,"performance_record_id"?: string | null,"performed_at"?: string | null,"performed_by"?: string | null,"plan_id": string,"priority": string,"procedure_id": string,"quantity": number,"stage": number,"surfaces"?: (string)[],"tooth"?: number | null,"tooth_event_id"?: string | null
                  }
                  Update: {
                    "id"?: string,"notes"?: string,"performance_record_id"?: string | null,"performed_at"?: string | null,"performed_by"?: string | null,"plan_id"?: string,"priority"?: string,"procedure_id"?: string,"quantity"?: number,"stage"?: number,"surfaces"?: (string)[],"tooth"?: number | null,"tooth_event_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "treatment_plan_items_performance_record_id_fkey"
      columns: ["performance_record_id"]
isOneToOne: false
      referencedRelation: "clinical_records"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "treatment_plan_items_plan_id_fkey"
      columns: ["plan_id"]
isOneToOne: false
      referencedRelation: "treatment_plans"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "treatment_plan_items_procedure_id_fkey"
      columns: ["procedure_id"]
isOneToOne: false
      referencedRelation: "treatment_procedures"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "treatment_plan_items_tooth_event_id_fkey"
      columns: ["tooth_event_id"]
isOneToOne: false
      referencedRelation: "clinical_tooth_events"
      referencedColumns: ["id"]
    }
                  ]
                },"treatment_plans": {
                  Row: {
                    "author_id": string,"created_at": string,"id": string,"patient_id": string,"professional_id": string,"record_id": string,"title": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "author_id": string,"created_at"?: string,"id"?: string,"patient_id": string,"professional_id": string,"record_id": string,"title": string,"version"?: number
                  }
                  Update: {
                    "author_id"?: string,"created_at"?: string,"id"?: string,"patient_id"?: string,"professional_id"?: string,"record_id"?: string,"title"?: string,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "treatment_plans_patient_id_fkey"
      columns: ["patient_id"]
isOneToOne: false
      referencedRelation: "patients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "treatment_plans_professional_id_fkey"
      columns: ["professional_id"]
isOneToOne: false
      referencedRelation: "professionals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "treatment_plans_record_id_fkey"
      columns: ["record_id"]
isOneToOne: false
      referencedRelation: "clinical_records"
      referencedColumns: ["id"]
    }
                  ]
                },"treatment_procedures": {
                  Row: {
                    "active": boolean,"category": string,"code": string,"description": string,"id": string,"minutes": number | null,"name": string,"price": number,"updated_at": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"category": string,"code": string,"description": string,"id"?: string,"minutes"?: number | null,"name": string,"price": number,"updated_at"?: string,"version"?: number
                  }
                  Update: {
                    "active"?: boolean,"category"?: string,"code"?: string,"description"?: string,"id"?: string,"minutes"?: number | null,"name"?: string,"price"?: number,"updated_at"?: string,"version"?: number
                  }
                  Relationships: [

                  ]
                },"waiting_list": {
                  Row: {
                    "appointment_id": string | null,"close_reason": string | null,"created_at": string,"created_by": string,"date_from": string,"date_through": string,"flexible": boolean,"id": string,"matched_at": string | null,"patient_id": string,"priority": number,"professional_id": string | null,"service_id": string,"status": string,"time_from": string,"time_through": string,"updated_at": string,"weekdays": (number)[]
                  }
                  ComputedFields: never
                  Insert: {
                    "appointment_id"?: string | null,"close_reason"?: string | null,"created_at"?: string,"created_by": string,"date_from": string,"date_through": string,"flexible"?: boolean,"id"?: string,"matched_at"?: string | null,"patient_id": string,"priority": number,"professional_id"?: string | null,"service_id": string,"status"?: string,"time_from": string,"time_through": string,"updated_at"?: string,"weekdays": (number)[]
                  }
                  Update: {
                    "appointment_id"?: string | null,"close_reason"?: string | null,"created_at"?: string,"created_by"?: string,"date_from"?: string,"date_through"?: string,"flexible"?: boolean,"id"?: string,"matched_at"?: string | null,"patient_id"?: string,"priority"?: number,"professional_id"?: string | null,"service_id"?: string,"status"?: string,"time_from"?: string,"time_through"?: string,"updated_at"?: string,"weekdays"?: (number)[]
                  }
                  Relationships: [
                    {
      foreignKeyName: "waiting_list_appointment_id_fkey"
      columns: ["appointment_id"]
isOneToOne: true
      referencedRelation: "appointments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "waiting_list_patient_id_fkey"
      columns: ["patient_id"]
isOneToOne: false
      referencedRelation: "patients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "waiting_list_professional_id_fkey"
      columns: ["professional_id"]
isOneToOne: false
      referencedRelation: "professionals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "waiting_list_service_id_fkey"
      columns: ["service_id"]
isOneToOne: false
      referencedRelation: "services"
      referencedColumns: ["id"]
    }
                  ]
                },"working_hours": {
                  Row: {
                    "active": boolean,"closes_at": string,"created_at": string,"effective_dates": unknown,"id": string,"opens_at": string,"professional_id": string,"updated_at": string,"weekday": number
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"closes_at": string,"created_at"?: string,"effective_dates": unknown,"id"?: string,"opens_at": string,"professional_id": string,"updated_at"?: string,"weekday": number
                  }
                  Update: {
                    "active"?: boolean,"closes_at"?: string,"created_at"?: string,"effective_dates"?: unknown,"id"?: string,"opens_at"?: string,"professional_id"?: string,"updated_at"?: string,"weekday"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "working_hours_professional_id_fkey"
      columns: ["professional_id"]
isOneToOne: false
      referencedRelation: "professionals"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "add_block":
{ Args: { "p_end": string,"p_kind": string,"p_professional": string,"p_start": string }; Returns: string
                           },
"admin_context_v1341":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"admin_context_v136":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"admin_context_v14":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"admin_context_v15":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"admin_context_v151":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"agenda_command_v134":
{ Args: { "p_key": string,"p_payload": Json }; Returns: Json
                           },
"agenda_operation_permission":
{ Args: { "p_operation": string }; Returns: string
                           },
"agenda_read_v1341":
{ Args: { "p_from": string,"p_professional"?: string,"p_search"?: string,"p_status"?: string,"p_through": string }; Returns: Json
                           },
"agenda_scope":
{ Args: { "p_permission": string,"p_professional"?: string }; Returns: Json
                           },
"agenda_slot":
{ Args: { "clinic": Omit<Database["booking"]['Tables']["clinic_settings"]['Row'], Database["booking"]['Tables']["clinic_settings"]['ComputedFields']>,"day": string,"ignored"?: string,"professional": string,"starts": string,"svc": Omit<Database["booking"]['Tables']["services"]['Row'], Database["booking"]['Tables']["services"]['ComputedFields']> }; Returns: Record<string, unknown>
                           },
"anonymize_contact":
{ Args: { "p_patient": string }; Returns: undefined
                           },
"available_slots":
{ Args: { "clinic": Omit<Database["booking"]['Tables']["clinic_settings"]['Row'], Database["booking"]['Tables']["clinic_settings"]['ComputedFields']>,"except_appointment"?: string,"first_day": string,"last_day": string,"only_professional"?: string,"reference_time": string,"service": Omit<Database["booking"]['Tables']["services"]['Row'], Database["booking"]['Tables']["services"]['ComputedFields']> }; Returns: {
              "day": string,"ends_at": string,"occupied": unknown,"professional_id": string,"starts_at": string
            }[]
                           },
"change_journey":
{ Args: { "p_payload": Json }; Returns: Json
                           },
"change_status":
{ Args: { "p_appointment": string,"p_status": Database["booking"]['Enums']["appointment_status"] }; Returns: undefined
                           },
"change_waiting":
{ Args: { "p_payload": Json }; Returns: Json
                           },
"clinical_content_valid":
{ Args: { "p_content": Json,"p_keys": (string)[],"p_limit": number }; Returns: boolean
                           },
"clinical_encounter_is_future":
{ Args: { "p_id": string }; Returns: boolean
                           },
"clinical_scope":
{ Args: { "p_patient"?: string,"p_permission": string }; Returns: string
                           },
"document_assert_portal":
{ Args: { "p_scope": Json }; Returns: undefined
                           },
"document_facts":
{ Args: { "p_appointment": string,"p_kind": string,"p_record": string }; Returns: Json
                           },
"document_payload_valid":
{ Args: { "p_content": Json,"p_kind": string }; Returns: boolean
                           },
"document_permitted":
{ Args: { "p_action"?: string,"p_kind": string,"p_professional": string,"p_scope": Json }; Returns: boolean
                           },
"document_snapshot":
{ Args: { "d": Omit<Database["booking"]['Tables']["clinical_documents"]['Row'], Database["booking"]['Tables']["clinical_documents"]['ComputedFields']> }; Returns: Json
                           },
"journey_state":
{ Args: { "a": Omit<Database["booking"]['Tables']["appointments"]['Row'], Database["booking"]['Tables']["appointments"]['ComputedFields']>,"j": Omit<Database["booking"]['Tables']["reception_journeys"]['Row'], Database["booking"]['Tables']["reception_journeys"]['ComputedFields']> }; Returns: string
                           },
"journey_times":
{ Args: { "j": Omit<Database["booking"]['Tables']["reception_journeys"]['Row'], Database["booking"]['Tables']["reception_journeys"]['ComputedFields']> }; Returns: Json
                           },
"link_active_patient":
{ Args: { "p_id": string }; Returns: string
                           },
"online_service":
{ Args: { "service_slug": string }; Returns: {
              "active": boolean,
"after_minutes": number,
"before_minutes": number,
"created_at": string,
"display_name": string,
"duration_minutes": number,
"id": string,
"online": boolean,
"slug": string,
"treatment_slug": string | null,
"updated_at": string
            }
                          SetofOptions: {
        from: "*"
        to: "services"
        isOneToOne: true
        isSetofReturn: false
      } },
"patient_visible":
{ Args: { "p_id": string,"p_staff": string }; Returns: boolean
                           },
"purge_expired_keys":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"require_admin":
{ Args: { "p_permission": string,"p_professional"?: string }; Returns: string
                           },
"reschedule":
{ Args: { "p_appointment": string,"p_day": string,"p_professional": string,"p_start": string }; Returns: string
                           },
"test_clinic":
{ Args: Record<PropertyKey, never>; Returns: {
              "booking_enabled": boolean,
"contact_retention_days": number | null,
"created_at": string,
"display_name": string,
"id": string,
"idempotency_hours": number,
"maximum_days": number,
"minimum_notice_minutes": number,
"no_show_grace_minutes": number,
"pending_occupies": boolean,
"privacy_notice_version": string,
"slot_step_minutes": number,
"test_environment": boolean,
"timezone": string,
"updated_at": string
            }
                          SetofOptions: {
        from: "*"
        to: "clinic_settings"
        isOneToOne: true
        isSetofReturn: false
      } },
"test_protocol":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"treatment_acceptance":
{ Args: { "p_actor": string,"p_reason": string,"p_selected": Json,"p_terms": Json }; Returns: Json
                           },
"treatment_active_patient":
{ Args: { "p_id": string }; Returns: boolean
                           },
"treatment_budget_terms":
{ Args: { "p_data": Json,"p_plan": string,"p_prior": Json }; Returns: Json
                           },
"treatment_effective_status":
{ Args: { "p_status": string,"p_terms": Json }; Returns: string
                           },
"treatment_installments":
{ Args: { "p_count": number,"p_entry": number,"p_total": number }; Returns: Json
                           },
"treatment_plan_scope":
{ Args: { "p_grant": string,"p_plan": Omit<Database["booking"]['Tables']["treatment_plans"]['Row'], Database["booking"]['Tables']["treatment_plans"]['ComputedFields']>,"p_scope": Json }; Returns: undefined
                           },
"treatment_require":
{ Args: { "p_grant": string,"p_professional"?: string,"p_scope": Json }; Returns: undefined
                           },
"valid_cpf":
{ Args: { "value": string }; Returns: boolean
                           },
"waiting_fits":
{ Args: { "p_day": string,"p_ends": string,"p_professional": string,"p_starts": string,"w": Omit<Database["booking"]['Tables']["waiting_list"]['Row'], Database["booking"]['Tables']["waiting_list"]['ComputedFields']> }; Returns: boolean
                           },
"waiting_state":
{ Args: { "p_today": string,"w": Omit<Database["booking"]['Tables']["waiting_list"]['Row'], Database["booking"]['Tables']["waiting_list"]['ComputedFields']> }; Returns: string
                           }
          }
          Enums: {
            "admin_role": "proprietario"|"recepcao"|"profissional"|"operador","appointment_status": "solicitado"|"confirmado"|"recusado"|"cancelado"|"expirado"|"remarcado"|"concluido"|"nao-compareceu"
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"booking_api": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "admin_agenda_adjusted_availability":
{ Args: { "p_date": string,"p_duration": number,"p_professional": string,"p_service": string }; Returns: Json
                           },
            "admin_agenda_availability":
{ Args: { "p_date": string,"p_event"?: string,"p_professional": string,"p_service": string }; Returns: Json
                           },
"admin_agenda_command":
{ Args: { "p_key": string,"p_payload": Json }; Returns: Json
                           },
"admin_agenda_hours":
{ Args: { "p_professional": string,"p_target": Json }; Returns: Json
                           },
"admin_agenda_read":
{ Args: { "p_from": string,"p_professional"?: string,"p_search"?: string,"p_status"?: string,"p_through": string }; Returns: Json
                           },
"admin_agenda_recover":
{ Args: { "p_key": string,"p_operation": string,"p_started_at": string }; Returns: Json
                           },
"admin_audit_history":
{ Args: { "p_kind"?: string,"p_operation"?: string,"p_page"?: number,"p_reference"?: string }; Returns: Json
                           },
"admin_audit_recent":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"admin_clinical_access":
{ Args: { "p_patient": string }; Returns: boolean
                           },
"admin_clinical_list":
{ Args: { "p_query"?: string }; Returns: Json
                           },
"admin_clinical_read":
{ Args: { "p_patient": string }; Returns: Json
                           },
"admin_clinical_subject":
{ Args: { "p_appointment": string }; Returns: string
                           },
"admin_clinical_write":
{ Args: { "p_data": Json,"p_key": string,"p_patient": string }; Returns: string
                           },
"admin_context":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"admin_document_read":
{ Args: { "p_id": string,"p_pdf"?: boolean,"p_version"?: number }; Returns: Json
                           },
"admin_pharma": { Args: { "p_data": Json }; Returns: Json },
"admin_rx": { Args: { "p_data": Json }; Returns: Json },
"admin_document_write":
{ Args: { "p_data": Json,"p_key": string }; Returns: string
                           },
"admin_documents_encounters":
{ Args: { "p_kind": string,"p_lineage"?: string,"p_query": string }; Returns: Json
                           },
"admin_documents_list":
{ Args: { "p_filters": Json }; Returns: Json
                           },
"admin_controller_query":
{ Args: { "p_data": Json }; Returns: Json
                           },
"admin_controller_write":
{ Args: { "p_data": Json,"p_key": string }; Returns: Json
                           },
"portal_gate":
{ Args: Record<PropertyKey, never>; Returns: string | null
                           },
"portal_claim":
{ Args: { "p_code": string }; Returns: boolean
                           },
"portal_session":
{ Args: { "p_action": string }; Returns: boolean
                           },
"portal_rate_limit":
{ Args: { "p_digest": string; "p_global": boolean }; Returns: boolean
                           },
"portal_read":
{ Args: { "p_data": Json }; Returns: Json
                           },
"portal_write":
{ Args: { "p_data": Json; "p_key": string }; Returns: Json
                           },
"portal_staff_read":
{ Args: { "p_data": Json }; Returns: Json
                           },
"portal_staff_write":
{ Args: { "p_data": Json; "p_key": string }; Returns: Json
                           },
"intelligence_read":
{ Args: { "p_op": string }; Returns: Json
                           },
"intelligence_start":
{ Args: { "p_id": string; "p_query": Json }; Returns: Json
                           },
"intelligence_finish":
{ Args: { "p_id": string; "p_state": string }; Returns: boolean
                           },
"intelligence_delete":
{ Args: { "p_id": string | null }; Returns: number
                           },
"intelligence_manage":
{ Args: { "p_data": Json }; Returns: boolean
                           },
"admin_bi_query":
{ Args: { "p_data": Json }; Returns: Json
                           },
"admin_bi_goal":
{ Args: { "p_data": Json }; Returns: Json
                           },
"admin_crm_query":
{ Args: { "p_data": Json }; Returns: Json
                           },
"admin_crm_write":
{ Args: { "p_data": Json,"p_key": string }; Returns: Json
                           },
"admin_lab_query":
{ Args: { "p_data": Json }; Returns: Json
                           },
"admin_lab_write":
{ Args: { "p_data": Json,"p_key": string }; Returns: Json
                           },
"admin_inventory_query":
{ Args: { "p_data": Json }; Returns: Json
                           },
"admin_inventory_write":
{ Args: { "p_data": Json,"p_key": string }; Returns: Json
                           },
"admin_finance_query":
{ Args: { "p_data": Json }; Returns: Json
                           },
"admin_finance_write":
{ Args: { "p_data": Json,"p_key": string }; Returns: string
                           },
"admin_operational_history":
{ Args: { "p_id": string,"p_kind": string }; Returns: Json
                           },
"admin_operational_read":
{ Args: { "p_filters"?: Json,"p_module": string }; Returns: Json
                           },
"admin_patient_list":
{ Args: { "p_page"?: number,"p_search"?: string,"p_state"?: string }; Returns: Json
                           },
"admin_patient_profile":
{ Args: { "p_id": string }; Returns: Json
                           },
"admin_patient_save":
{ Args: { "p_data": Json,"p_key": string }; Returns: Json
                           },
"admin_register_access":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"admin_treatment_query":
{ Args: { "p_data": Json }; Returns: Json
                           },
"admin_treatment_write":
{ Args: { "p_data": Json,"p_key": string }; Returns: string
                           },
"availability":
{ Args: { "p_days": boolean,"p_from": string,"p_service": string,"p_through": string }; Returns: Json
                           },
"catalog":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"clinic_instance":
{ Args: Record<PropertyKey, never>; Returns: string | null
                           },
"consume_rate_limit":
{ Args: { "p_scope": string,"p_subject": string }; Returns: boolean
                           },
"request_appointment":
{ Args: { "p_day": string,"p_email": string,"p_full_name": string,"p_key_digest": string,"p_notice_version": string,"p_phone": string,"p_request_digest": string,"p_service": string,"p_start": string }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "booking">]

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
  "booking": {
          Enums: {
            "admin_role": ["proprietario", "recepcao", "profissional", "operador"],"appointment_status": ["solicitado", "confirmado", "recusado", "cancelado", "expirado", "remarcado", "concluido", "nao-compareceu"]
          }
        },"booking_api": {
          Enums: {

          }
        }
} as const
