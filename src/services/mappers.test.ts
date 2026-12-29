import test from 'node:test';
import assert from 'node:assert/strict';
import {
  fromDbPriority,
  mapDbCustomer,
  mapDbRepairJob,
  mapDbTechnician,
  sanitizeSearchQuery,
  toDbPriority,
} from './mappers';

test('toDbPriority and fromDbPriority map Normal <-> Medium cleanly', () => {
  assert.equal(toDbPriority('Normal'), 'Medium');
  assert.equal(toDbPriority('Urgent'), 'Urgent');
  assert.equal(fromDbPriority('Medium'), 'Normal');
  assert.equal(fromDbPriority('High'), 'High');
});

test('sanitizeSearchQuery strips PostgREST filter injection characters', () => {
  assert.equal(sanitizeSearchQuery('98204,status.eq.Delivered()'), '98204status.eq.Delivered');
  assert.equal(sanitizeSearchQuery("  Vikram's \"Laptop\"  "), 'Vikrams Laptop');
});

test('mapDbCustomer and mapDbTechnician map workspace rows to UI types', () => {
  const customer = mapDbCustomer({
    id: 'cust-1',
    business_id: 'biz-1',
    name: 'Ananya Deshmukh',
    phone: '+91 98204 11234',
    email: 'ananya@example.in',
    address: 'Indiranagar, Bengaluru',
    notes: 'Prefers WhatsApp updates',
    created_at: '2026-12-20T09:00:00Z',
  });
  assert.equal(customer.name, 'Ananya Deshmukh');
  assert.equal(customer.notes, 'Prefers WhatsApp updates');

  const tech = mapDbTechnician({
    id: 'tech-1',
    business_id: 'biz-1',
    user_id: null,
    name: 'Aarav Mehta',
    phone: '+91 98111 22334',
    email: 'aarav@shop.in',
    specialization: 'OLED & Micro-soldering',
    is_active: true,
    created_at: '2026-11-15T10:00:00Z',
  });
  assert.equal(tech.specialty, 'OLED & Micro-soldering');
  assert.equal(tech.active, true);
  assert.equal(tech.joinedDate, '2026-11-15');
});

test('mapDbRepairJob builds RepairJob with chronological updates and warranty', () => {
  const job = mapDbRepairJob(
    {
      id: 'job-1',
      business_id: 'biz-1',
      customer_id: 'cust-1',
      assigned_technician_id: 'tech-1',
      repair_number: 'RP-2026-0042',
      device_type: 'Smartphone',
      device_name: 'iPhone 15 Pro Max',
      brand: 'Apple',
      model: 'A2849',
      serial_number: 'IMEI359876543210123',
      reported_issue: 'Cracked OLED glass',
      physical_condition: 'Minor frame scuff top-right',
      accessories_received: ['SIM Tray'],
      diagnosis: 'Display replacement required.',
      estimated_cost: 14900,
      final_cost: null,
      status: 'Delivered',
      priority: 'Medium',
      received_at: '2026-12-24T09:00:00Z',
      expected_completion_at: '2026-12-26T18:00:00Z',
      completed_at: '2026-12-26T16:00:00Z',
      created_at: '2026-12-24T09:00:00Z',
    },
    [
      {
        id: 'u-2',
        business_id: 'biz-1',
        repair_job_id: 'job-1',
        updated_by: 'user-1',
        updated_by_name: 'Aarav Mehta',
        old_status: 'Quality Check',
        new_status: 'Delivered',
        description: 'Handed over after QC.',
        visible_to_customer: true,
        created_at: '2026-12-26T16:00:00Z',
      },
      {
        id: 'u-1',
        business_id: 'biz-1',
        repair_job_id: 'job-1',
        updated_by: 'user-1',
        updated_by_name: 'Desk',
        old_status: null,
        new_status: 'Received',
        description: 'Intake complete.',
        visible_to_customer: true,
        created_at: '2026-12-24T09:00:00Z',
      },
    ],
    {
      defaultGstRate: 18,
      defaultWarrantyDays: 90,
      warrantyTerms: 'Excludes liquid damage.',
    }
  );

  assert.equal(job.repairId, 'RP-2026-0042');
  assert.equal(job.priority, 'Normal');
  assert.equal(job.warranty.status, 'active');
  assert.equal(job.warranty.certificateNumber, 'RPW-2026-0042');
  assert.equal(job.updates[0].status, 'Received');
  assert.equal(job.updates[1].status, 'Delivered');
  assert.equal(job.approval.subtotal + job.approval.gstAmount, 14900);
});
