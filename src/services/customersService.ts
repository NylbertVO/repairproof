import { supabase } from '../lib/supabase';
import type { Customer } from '../types';
import type { Database } from '../types/database';
import { mapDbCustomer, sanitizeSearchQuery } from './mappers';

export interface CustomerWriteInput {
  name: string;
  phone: string;
  email?: string;
  address?: string;
  notes?: string;
}

function requireClient() {
  if (!supabase) {
    throw new Error('Supabase client is not configured.');
  }
  return supabase;
}

export async function listCustomers(businessId: string, search?: string): Promise<Customer[]> {
  const client = requireClient();
  let query = client
    .from('customers')
    .select('id, business_id, name, phone, email, address, notes, created_at')
    .eq('business_id', businessId)
    .order('created_at', { ascending: false });

  const clean = search ? sanitizeSearchQuery(search) : '';
  if (clean) {
    query = query.or(`phone.ilike.%${clean}%,name.ilike.%${clean}%,email.ilike.%${clean}%`);
  }

  const { data, error } = await query;
  if (error) {
    throw new Error(error.message);
  }
  return (data ?? []).map(mapDbCustomer);
}

export async function getCustomerById(businessId: string, customerId: string): Promise<Customer | null> {
  const client = requireClient();
  const { data, error } = await client
    .from('customers')
    .select('id, business_id, name, phone, email, address, notes, created_at')
    .eq('business_id', businessId)
    .eq('id', customerId)
    .maybeSingle();

  if (error) {
    throw new Error(error.message);
  }
  return data ? mapDbCustomer(data) : null;
}

export async function createCustomer(
  businessId: string,
  input: CustomerWriteInput
): Promise<Customer> {
  const client = requireClient();
  const { data, error } = await client
    .from('customers')
    .insert({
      business_id: businessId,
      name: input.name.trim(),
      phone: input.phone.trim(),
      email: input.email?.trim() ?? '',
      address: input.address?.trim() ?? '',
      notes: input.notes?.trim() ?? '',
    })
    .select('id, business_id, name, phone, email, address, notes, created_at')
    .single();

  if (error) {
    throw new Error(error.message);
  }
  return mapDbCustomer(data);
}

export async function updateCustomer(
  businessId: string,
  customerId: string,
  input: Partial<CustomerWriteInput>
): Promise<Customer> {
  const client = requireClient();
  const patch: Database['public']['Tables']['customers']['Update'] = {};
  if (input.name !== undefined) patch.name = input.name.trim();
  if (input.phone !== undefined) patch.phone = input.phone.trim();
  if (input.email !== undefined) patch.email = input.email.trim();
  if (input.address !== undefined) patch.address = input.address.trim();
  if (input.notes !== undefined) patch.notes = input.notes.trim();

  const { data, error } = await client
    .from('customers')
    .update(patch)
    .eq('business_id', businessId)
    .eq('id', customerId)
    .select('id, business_id, name, phone, email, address, notes, created_at')
    .single();

  if (error) {
    throw new Error(error.message);
  }
  return mapDbCustomer(data);
}
