import { beforeEach, describe, expect, it } from 'vitest';
import { dataService } from '@/services/dataService';

describe('End-to-End Acceptance Workflow (Local Data Service)', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('supports admin employee creation, multi-employee assignment, independent completion, and reminder stopping', async () => {
    const admin = dataService.localAuthenticate('admin@techvue.local', 'Admin@1234');
    expect(admin).not.toBeNull();
    expect(admin?.role).toBe('ADMIN');

    // 1. Admin creates a new staff employee
    const newStaff = await dataService.createEmployee({
      full_name: 'Meera Krishnan',
      email: 'meera@techvue.local',
      password: 'TempPassword123',
      department: 'Field Sales',
      designation: 'Sales Executive',
      role: 'STAFF',
    });
    expect(newStaff.employee_id).toBe('TV004');
    expect(newStaff.must_change_password).toBe(true);

    // 2. Staff signs in and changes temporary password
    const loggedStaff = dataService.localAuthenticate('meera@techvue.local', 'TempPassword123');
    expect(loggedStaff).not.toBeNull();
    await dataService.changeOwnPassword(newStaff.id, 'SecurePass@999');
    const updatedStaff = dataService.localGetProfile(newStaff.id);
    expect(updatedStaff?.must_change_password).toBe(false);

    // 3. Admin assigns one task to two employees (TV002 & TV004)
    const profiles = await dataService.listProfiles();
    const ananya = profiles.find((p) => p.employee_id === 'TV002')!;
    const cats = await dataService.listCategories();

    await dataService.createTaskWithAssignments(admin!, {
      title: 'Q4 Renewal Call',
      category_id: cats[0].id,
      customer_id: null,
      customer_name: 'Global Tech',
      customer_phone: '+91 90000 00001',
      customer_email: null,
      customer_location: 'Bengaluru',
      description: 'Follow up on renewal',
      instructions: 'Record remarks',
      priority: 'high',
      due_at: new Date().toISOString(),
      estimated_duration_minutes: 30,
      reminder_interval_minutes: 90,
      employee_ids: [ananya.id, newStaff.id],
      is_personal: false,
    });

    // 4. Both employees see their independent assignment
    const meeraTasks = await dataService.listAssignments(updatedStaff!);
    const q4Meera = meeraTasks.find((a) => a.task?.title === 'Q4 Renewal Call');
    expect(q4Meera).toBeDefined();

    // 5. Meera completes her assignment with remarks; Ananya's remains active
    await dataService.completeAssignment(updatedStaff!, q4Meera!.id, 'Successfully completed', 'Customer confirmed renewal');

    const meeraAfter = (await dataService.listAssignments(updatedStaff!)).find((a) => a.id === q4Meera!.id);
    expect(meeraAfter?.status).toBe('completed');
    expect(meeraAfter?.completion_remarks).toBe('Customer confirmed renewal');

    const ananyaTasks = await dataService.listAssignments(ananya);
    const q4Ananya = ananyaTasks.find((a) => a.task?.title === 'Q4 Renewal Call');
    expect(q4Ananya?.status).not.toBe('completed');

    // 6. Simulating reminder tick only fires for unfinished assignments, NOT Meera's completed one
    const notifsBefore = (await dataService.listNotifications(updatedStaff!.id)).length;
    dataService.localSimulateReminderTick();
    const notifsAfter = (await dataService.listNotifications(updatedStaff!.id)).length;
    expect(notifsAfter).toBe(notifsBefore);
  });
});
