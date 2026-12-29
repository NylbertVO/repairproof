import { supabase } from '../lib/supabase';
import type { Technician } from '../types';
import type { Database } from '../types/database';
import { mapDbTechnician } from './mappers';

export interface TechnicianWriteInput {
  name: string;
  phone?: string;
  email?: string;
  specialty: string;
  isActive?: boolean;
}

function requireClient() {
  if (!supabase) {
    throw new Error('Supabase client is not configured.');
  }
  return supabase;
}

export async function listTechnicians(businessId: string): Promise<Technician[]> {
  const client = requireClient();
  const { data, error } = await client
    .from('technicians')
    .select('id, business_id, user_id, name, phone, email, specialization, is_active, created_at')
    .eq('business_id', businessId)
    .order('created_at', { ascending: true });

  if (error) {
    throw new Error(error.message);
  }
  return (data ?? []).map(mapDbTechnician);
}

export async function createTechnician(
  businessId: string,
  input: TechnicianWriteInput
): Promise<Technician> {
  const client = requireClient();
  const { data, error } = await client
    .from('technicians')
    .insert({
      business_id: businessId,
      name: input.name.trim(),
      phone: input.phone?.trim() ?? '',
      email: input.email?.trim() ?? '',
      specialization: input.specialty.trim() || 'General Device Diagnostics',
      is_active: input.isActive ?? true,
    })
    .select('id, business_id, user_id, name, phone, email, specialization, is_active, created_at')
    .single();

  if (error) {
    throw new Error(error.message);
  }
  return mapDbTechnician(data);
}

export async function updateTechnician(
  businessId: string,
  technicianId: string,
  input: Partial<TechnicianWriteInput>
): Promise<Technician> {
  const client = requireClient();
  const patch: Database['public']['Tables']['technicians']['Update'] = {};
  if (input.name !== undefined) patch.name = input.name.trim();
  if (input.phone !== undefined) patch.phone = input.phone.trim();
  if (input.email !== undefined) patch.email = input.email.trim();
  if (input.specialty !== undefined) patch.specialization = input.specialty.trim();
  if (input.isActive !== undefined) patch.is_active = input.isActive;

  const { data, error } = await client
    .from('technicians')
    .update(patch)
    .eq('business_id', businessId)
    .eq('id', technicianId)
    .select('id, business_id, user_id, name, phone, email, specialization, is_active, created_at')
    .single();

  if (error) {
    throw new Error(error.message);
  }
  return mapDbTechnician(data);
}
